/**
 * Handler multi-tenant 100% passivo do webhook da Evolution API.
 *
 * Ordem estrita de execução:
 * 1. Interpretar evento e descartar grupos/broadcasts/reações/protocolo.
 * 2. Resolver instância em `whatsapp_instances` e validar `webhook_secret` em tempo constante.
 * 3. Se evento de conexão -> atualizar status e disparar alerta ao operador em caso de queda.
 * 4. Se mensagem -> consultar `client_blacklist` ANTES de persistir qualquer texto ou mídia.
 * 5. Persistir conversa + mensagem de forma idempotente (nunca responder nem disparar mensagem).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isPhoneBlacklisted } from '../lib/phone.js'
import { interpretarEventoEvolution, segredoConfere } from './webhook-parser.js'

export type InstanceRecord = {
  id: string
  client_id: string
  instance_name: string
  webhook_secret: string
  connection_status: string
}

export type ConversationRecord = {
  id: string
  remote_jid: string
  lid_jid: string | null
  phone_e164: string | null
  contact_name: string | null
  lead_source?: string | null
  ad_context?: Record<string, unknown> | null
  first_inbound_at: string | null
  first_response_at: string | null
  last_inbound_at: string | null
  last_outbound_at: string | null
  last_message_at: string | null
}

export type WebhookResult =
  | { httpStatus: 200; action: 'ignored'; reason: string }
  | { httpStatus: 200; action: 'connection_updated'; instance: string; state: string; alerted: boolean }
  | { httpStatus: 200; action: 'message_saved'; conversationId: string; duplicate: boolean }
  | { httpStatus: 401; action: 'unauthorized'; reason: string }

export type WebhookRepository = {
  findInstanceByName(instanceName: string): Promise<InstanceRecord | null>
  updateInstanceConnection(instanceId: string, state: string, seenAtIso: string): Promise<void>
  listClientBlacklist(clientId: string): Promise<string[]>
  findConversation(instanceId: string, remoteJid: string, lidJid?: string): Promise<ConversationRecord | null>
  upsertConversation(payload: {
    id?: string
    client_id: string
    instance_id: string
    remote_jid: string
    lid_jid: string | null
    phone_e164: string | null
    contact_name: string | null
    lead_source?: string
    ad_context?: Record<string, unknown> | null
    first_inbound_at: string | null
    first_response_at: string | null
    last_inbound_at: string | null
    last_outbound_at: string | null
    last_message_at: string
  }): Promise<{ id: string }>
  insertMessageIdempotent(payload: {
    client_id: string
    conversation_id: string
    instance_id: string
    external_id: string
    from_me: boolean
    msg_type: string
    text_content: string | null
    media_mime: string | null
    media_origin: unknown
    transcription_status: 'na' | 'pendente'
    quoted_external_id: string | null
    occurred_at: string
  }): Promise<{ inserted: boolean }>
  recomputeConversationTimestamps?(clientId: string, conversationId: string): Promise<void>
}

export function createSupabaseWebhookRepository(db: SupabaseClient): WebhookRepository {
  return {
    async findInstanceByName(instanceName) {
      const { data, error } = await db
        .from('whatsapp_instances')
        .select('id,client_id,instance_name,webhook_secret,connection_status')
        .eq('instance_name', instanceName)
        .maybeSingle()
      if (error) throw error
      return data as InstanceRecord | null
    },

    async updateInstanceConnection(instanceId, state, seenAtIso) {
      const { error } = await db
        .from('whatsapp_instances')
        .update({ connection_status: state, last_seen_at: seenAtIso })
        .eq('id', instanceId)
      if (error) throw error
    },

    async listClientBlacklist(clientId) {
      const { data, error } = await db
        .from('client_blacklist')
        .select('phone_e164')
        .eq('client_id', clientId)
      if (error) throw error
      return (data ?? []).map(row => String(row.phone_e164))
    },

    async findConversation(instanceId, remoteJid, lidJid) {
      const selectCols =
        'id,remote_jid,lid_jid,phone_e164,contact_name,lead_source,ad_context,first_inbound_at,first_response_at,last_inbound_at,last_outbound_at,last_message_at'

      const byRemote = await db
        .from('conversations')
        .select(selectCols)
        .eq('instance_id', instanceId)
        .eq('remote_jid', remoteJid)
        .maybeSingle()
      if (byRemote.error) throw byRemote.error
      if (byRemote.data) return byRemote.data as ConversationRecord

      if (lidJid) {
        const byLid = await db
          .from('conversations')
          .select(selectCols)
          .eq('instance_id', instanceId)
          .eq('lid_jid', lidJid)
          .maybeSingle()
        if (byLid.error) throw byLid.error
        if (byLid.data) return byLid.data as ConversationRecord
      }

      return null
    },

    async upsertConversation(payload) {
      if (payload.id) {
        const { id, ...fields } = payload
        const { data, error } = await db
          .from('conversations')
          .update(fields)
          .eq('id', id)
          .select('id')
          .single()
        if (error) throw error
        return { id: String(data.id) }
      }

      const { data, error } = await db
        .from('conversations')
        .upsert(payload, { onConflict: 'instance_id,remote_jid' })
        .select('id')
        .single()
      if (error) throw error
      return { id: String(data.id) }
    },

    async insertMessageIdempotent(payload) {
      const { data, error } = await db
        .from('messages')
        .upsert(payload, { onConflict: 'instance_id,external_id', ignoreDuplicates: true })
        .select('id')
      if (error) throw error
      return { inserted: Array.isArray(data) && data.length > 0 }
    },

    async recomputeConversationTimestamps(clientId, conversationId) {
      const { data, error } = await db
        .from('messages')
        .select('from_me,occurred_at')
        .eq('client_id', clientId)
        .eq('conversation_id', conversationId)
        .order('occurred_at', { ascending: true })
      if (error) throw error
      const rows = (data ?? []) as { from_me: boolean; occurred_at: string }[]
      if (rows.length === 0) return

      const firstIn = rows.find(r => !r.from_me)?.occurred_at ?? null
      const firstInMs = firstIn ? Date.parse(firstIn) : NaN
      const firstResp =
        Number.isFinite(firstInMs)
          ? rows.find(r => r.from_me && Date.parse(r.occurred_at) >= firstInMs)?.occurred_at ?? null
          : null

      let lastIn: string | null = null
      let lastOut: string | null = null
      for (const r of rows) {
        if (r.from_me) lastOut = r.occurred_at
        else lastIn = r.occurred_at
      }
      const lastMsg = rows[rows.length - 1]!.occurred_at

      const { error: updErr } = await db
        .from('conversations')
        .update({
          first_inbound_at: firstIn,
          first_response_at: firstResp,
          last_inbound_at: lastIn,
          last_outbound_at: lastOut,
          last_message_at: lastMsg,
        })
        .eq('id', conversationId)
        .eq('client_id', clientId)
      if (updErr) throw updErr
    },
  }
}

export type DisconnectNotifier = (alert: {
  clientId: string
  instanceName: string
  previousState: string
  newState: string
  detectedAt: string
}) => Promise<void>

export async function defaultDisconnectNotifier(alert: {
  clientId: string
  instanceName: string
  previousState: string
  newState: string
  detectedAt: string
}): Promise<void> {
  console.warn('[ALERTA_CONEXAO]', JSON.stringify(alert))
  const webhookUrl = process.env.OPERATOR_ALERT_WEBHOOK_URL?.trim()
  if (!webhookUrl) return

  await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: `⚠️ Instância Evolution "${alert.instanceName}" (client ${alert.clientId}) mudou de "${alert.previousState}" para "${alert.newState}" em ${alert.detectedAt}.`,
      ...alert,
    }),
    signal: AbortSignal.timeout(8_000),
  }).catch(err => {
    console.error('[ALERTA_CONEXAO_ERRO]', err instanceof Error ? err.message : err)
  })
}

function maxIso(a: string | null, b: string): string {
  if (!a) return b
  return Date.parse(b) >= Date.parse(a) ? b : a
}

function minIso(a: string | null, b: string): string {
  if (!a) return b
  return Date.parse(b) <= Date.parse(a) ? b : a
}

export async function handleEvolutionWebhook(params: {
  body: unknown
  secretHeader: string | null | undefined
  repo: WebhookRepository
  notifyDisconnect?: DisconnectNotifier
  now?: () => Date
}): Promise<WebhookResult> {
  const { body, secretHeader, repo, notifyDisconnect = defaultDisconnectNotifier, now = () => new Date() } = params
  const evento = interpretarEventoEvolution(body)

  if (evento.tipo === 'ignorado') {
    return { httpStatus: 200, action: 'ignored', reason: evento.motivo }
  }

  const instance = await repo.findInstanceByName(evento.instancia)
  if (!instance) {
    return { httpStatus: 200, action: 'ignored', reason: `instância não cadastrada: ${evento.instancia}` }
  }

  if (!segredoConfere(secretHeader, instance.webhook_secret)) {
    return { httpStatus: 401, action: 'unauthorized', reason: 'segredo inválido' }
  }

  const nowIso = now().toISOString()

  if (evento.tipo === 'conexao') {
    await repo.updateInstanceConnection(instance.id, evento.estado, nowIso)
    const disconnected = ['close', 'closed', 'disconnected', 'logout'].includes(evento.estado)
    const shouldAlert = disconnected && instance.connection_status !== evento.estado

    if (shouldAlert) {
      await notifyDisconnect({
        clientId: instance.client_id,
        instanceName: instance.instance_name,
        previousState: instance.connection_status,
        newState: evento.estado,
        detectedAt: nowIso,
      })
    }

    return {
      httpStatus: 200,
      action: 'connection_updated',
      instance: instance.instance_name,
      state: evento.estado,
      alerted: shouldAlert,
    }
  }

  // Busca conversa existente (também ajuda a resolver @lid já conhecido para phone_e164)
  const existing = await repo.findConversation(instance.id, evento.remoteJid, evento.lidJid)
  const resolvedPhone = evento.phoneE164 ?? existing?.phone_e164 ?? null

  // REGRA INVIOLÁVEL: checar client_blacklist ANTES de salvar texto ou registrar mídia.
  const blacklist = await repo.listClientBlacklist(instance.client_id)
  if (isPhoneBlacklisted(resolvedPhone, blacklist)) {
    return { httpStatus: 200, action: 'ignored', reason: 'blacklisted' }
  }

  const occurredIso = evento.occurredAt.toISOString()
  const firstInboundAt = !evento.fromMe
    ? minIso(existing?.first_inbound_at ?? null, occurredIso)
    : existing?.first_inbound_at ?? null

  // Primeira resposta humana do cliente após a primeira mensagem do lead
  let firstResponseAt = existing?.first_response_at ?? null
  if (evento.fromMe && !firstResponseAt && firstInboundAt && Date.parse(occurredIso) >= Date.parse(firstInboundAt)) {
    firstResponseAt = occurredIso
  }

  const conversation = await repo.upsertConversation({
    ...(existing ? { id: existing.id } : {}),
    client_id: instance.client_id,
    instance_id: instance.id,
    // Promove remote_jid de @lid para telefone real quando disponível
    remote_jid: evento.phoneE164 ? evento.remoteJid : existing?.remote_jid ?? evento.remoteJid,
    lid_jid: evento.lidJid ?? existing?.lid_jid ?? null,
    phone_e164: resolvedPhone,
    contact_name: evento.contactName ?? existing?.contact_name ?? null,
    ...(evento.leadSource === 'meta_ads'
      ? { lead_source: 'meta_ads', ad_context: evento.adContext ?? existing?.ad_context ?? null }
      : {}),
    first_inbound_at: firstInboundAt,
    first_response_at: firstResponseAt,
    last_inbound_at: !evento.fromMe ? maxIso(existing?.last_inbound_at ?? null, occurredIso) : existing?.last_inbound_at ?? null,
    last_outbound_at: evento.fromMe ? maxIso(existing?.last_outbound_at ?? null, occurredIso) : existing?.last_outbound_at ?? null,
    last_message_at: maxIso(existing?.last_message_at ?? null, occurredIso),
  })

  const inserted = await repo.insertMessageIdempotent({
    client_id: instance.client_id,
    conversation_id: conversation.id,
    instance_id: instance.id,
    external_id: evento.externalId,
    from_me: evento.fromMe,
    msg_type: evento.msgType,
    text_content: evento.textContent || null,
    media_mime: evento.mediaMime,
    media_origin: evento.mediaOrigin ?? null,
    transcription_status: evento.msgType === 'audio' ? 'pendente' : 'na',
    quoted_external_id: evento.quotedExternalId ?? null,
    occurred_at: occurredIso,
  })

  if (inserted.inserted && repo.recomputeConversationTimestamps) {
    await repo.recomputeConversationTimestamps(instance.client_id, conversation.id)
  }

  return {
    httpStatus: 200,
    action: 'message_saved',
    conversationId: conversation.id,
    duplicate: !inserted.inserted,
  }
}
