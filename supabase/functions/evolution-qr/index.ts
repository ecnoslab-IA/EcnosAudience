// Supabase Edge Function: evolution-qr
// Segurança: valida JWT do usuário + isolamento client_users (admin ou client_id).
// Mantém EVOLUTION_BASE_URL e EVOLUTION_API_KEY exclusivamente nos Secrets do Supabase.
// Modo 100% passivo: cria/conecta/verifica estado de instância, NUNCA dispara mensagens.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function randomHexSecret(bytes = 24): string {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}

function sanitizeInstanceName(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

function extractQr(payload: Record<string, unknown> | null): {
  qrBase64: string | null
  pairingCode: string | null
} {
  if (!payload) return { qrBase64: null, pairingCode: null }
  const nestedQr = (payload.qrcode as Record<string, unknown> | undefined) ?? {}
  const rawBase64 =
    (typeof payload.base64 === 'string' && payload.base64) ||
    (typeof nestedQr.base64 === 'string' && nestedQr.base64) ||
    null
  const pairingCode =
    (typeof payload.pairingCode === 'string' && payload.pairingCode) ||
    (typeof nestedQr.pairingCode === 'string' && nestedQr.pairingCode) ||
    null

  if (!rawBase64) return { qrBase64: null, pairingCode }
  const qrBase64 = rawBase64.startsWith('data:image/')
    ? rawBase64
    : `data:image/png;base64,${rawBase64}`
  return { qrBase64, pairingCode }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const evolutionBaseUrl = (Deno.env.get('EVOLUTION_BASE_URL') ?? '').replace(/\/+$/, '')
    const evolutionApiKey = Deno.env.get('EVOLUTION_API_KEY') ?? ''

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return jsonResponse({ error: 'Variáveis do Supabase ausentes na Edge Function' }, 500)
    }
    if (!evolutionBaseUrl || !evolutionApiKey) {
      return jsonResponse(
        { error: 'EVOLUTION_BASE_URL e EVOLUTION_API_KEY não configuradas nos Secrets do Supabase' },
        503,
      )
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Token de autenticação ausente' }, 401)
    }

    // 1. Valida JWT do usuário no Supabase Auth
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })
    const { data: userData, error: userErr } = await authClient.auth.getUser()
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Sessão inválida ou expirada' }, 401)
    }
    const userId = userData.user.id

    const body = (await req.json().catch(() => null)) as {
      action?: 'status' | 'connect' | 'create'
      clientId?: string
      instanceName?: string
    } | null

    const action = body?.action
    const clientId = body?.clientId?.trim()
    if (!action || !clientId) {
      return jsonResponse({ error: 'Parâmetros action e clientId são obrigatórios' }, 400)
    }

    // 2. Verifica autorização multi-tenant estrita (admin ou dono do clientId)
    const adminDb = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    })
    const { data: memberships, error: memErr } = await adminDb
      .from('client_users')
      .select('role,client_id')
      .eq('user_id', userId)

    if (memErr) throw memErr

    const isAdmin = (memberships ?? []).some(m => m.role === 'admin')
    const hasClientAccess = isAdmin || (memberships ?? []).some(m => m.client_id === clientId)
    if (!hasClientAccess) {
      return jsonResponse({ error: 'Acesso negado a este cliente' }, 403)
    }

    // Helper para chamar Evolution API (somente operações de instância/conexão)
    const evoFetch = async (path: string, init?: RequestInit) => {
      const res = await fetch(`${evolutionBaseUrl}${path}`, {
        ...init,
        headers: {
          apikey: evolutionApiKey,
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
        signal: AbortSignal.timeout(20_000),
      })
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
      return { ok: res.ok, status: res.status, json }
    }

    if (action === 'status' || action === 'connect') {
      const instanceName = body?.instanceName?.trim()
      if (!instanceName) {
        return jsonResponse({ error: 'instanceName é obrigatório' }, 400)
      }

      // Garante que a instância pertence ao clientId autorizado
      const { data: inst, error: instErr } = await adminDb
        .from('whatsapp_instances')
        .select('id,instance_name,client_id')
        .eq('client_id', clientId)
        .eq('instance_name', instanceName)
        .maybeSingle()

      if (instErr) throw instErr
      if (!inst) {
        return jsonResponse({ error: 'Instância não pertence a este cliente' }, 404)
      }

      const stateRes = await evoFetch(`/instance/connectionState/${encodeURIComponent(instanceName)}`, {
        method: 'GET',
      })
      const state = String(
        (stateRes.json?.instance as Record<string, unknown> | undefined)?.state ??
          stateRes.json?.state ??
          (stateRes.ok ? 'unknown' : `http_${stateRes.status}`),
      ).toLowerCase()

      await adminDb
        .from('whatsapp_instances')
        .update({ connection_status: state, last_seen_at: new Date().toISOString() })
        .eq('id', inst.id)

      if (action === 'status' || state === 'open') {
        return jsonResponse({
          ok: true,
          instanceName,
          connected: state === 'open',
          state,
          qrBase64: null,
          pairingCode: null,
        })
      }

      // action === 'connect' e instância não está aberta -> gera QR Code
      const qrRes = await evoFetch(`/instance/connect/${encodeURIComponent(instanceName)}`, {
        method: 'GET',
      })
      if (!qrRes.ok) {
        return jsonResponse({ error: `Evolution recusou gerar QR (${qrRes.status})` }, 502)
      }

      const { qrBase64, pairingCode } = extractQr(qrRes.json)

      await adminDb.from('lgpd_audit_logs').insert({
        client_id: clientId,
        actor_user_id: userId,
        action: 'qr_requested',
        metadata: { instance_name: instanceName },
      })

      return jsonResponse({
        ok: true,
        instanceName,
        connected: false,
        state,
        qrBase64,
        pairingCode,
      })
    }

    if (action === 'create') {
      const { data: clientRow, error: cErr } = await adminDb
        .from('clients')
        .select('id,slug')
        .eq('id', clientId)
        .single()
      if (cErr) throw cErr

      const requested = sanitizeInstanceName(body?.instanceName ?? '')
      if (!requested) {
        return jsonResponse({ error: 'Informe um nome válido para a instância (letras, números, hífen)' }, 400)
      }

      // Prefixa com o slug do cliente para evitar colisão entre tenants diferentes
      const prefix = sanitizeInstanceName(String(clientRow.slug))
      const finalName = requested.toLowerCase().startsWith(`${prefix.toLowerCase()}-`)
        ? requested
        : `${prefix}-${requested}`.slice(0, 48)

      const createRes = await evoFetch('/instance/create', {
        method: 'POST',
        body: JSON.stringify({
          instanceName: finalName,
          integration: 'WHATSAPP-BAILEYS',
          qrcode: true,
        }),
      })

      if (!createRes.ok) {
        return jsonResponse(
          { error: `Não foi possível criar instância na Evolution (${createRes.status})`, detail: createRes.json },
          502,
        )
      }

      const webhookSecret = randomHexSecret(24)
      const { data: saved, error: saveErr } = await adminDb
        .from('whatsapp_instances')
        .insert({
          client_id: clientId,
          instance_name: finalName,
          webhook_secret: webhookSecret,
          connection_status: 'connecting',
          last_seen_at: new Date().toISOString(),
        })
        .select('id,client_id,instance_name,connection_status,last_seen_at,created_at')
        .single()

      if (saveErr) throw saveErr

      let { qrBase64, pairingCode } = extractQr(createRes.json)
      if (!qrBase64) {
        const qrRes = await evoFetch(`/instance/connect/${encodeURIComponent(finalName)}`, { method: 'GET' })
        const extracted = extractQr(qrRes.json)
        qrBase64 = extracted.qrBase64
        pairingCode = extracted.pairingCode
      }

      await adminDb.from('lgpd_audit_logs').insert({
        client_id: clientId,
        actor_user_id: userId,
        action: 'qr_instance_created',
        metadata: { instance_name: finalName },
      })

      return jsonResponse({
        ok: true,
        instance: saved,
        connected: false,
        state: 'connecting',
        qrBase64,
        pairingCode,
      })
    }

    return jsonResponse({ error: 'Ação desconhecida' }, 400)
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Erro interno na Edge Function evolution-qr' },
      500,
    )
  }
})
