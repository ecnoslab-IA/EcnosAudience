/**
 * Cliente Evolution API 100% SOMENTE LEITURA.
 *
 * REGRA INVIOLÁVEL (AGENTS.md):
 * Este sistema NUNCA envia mensagens no WhatsApp dos clientes.
 * Nenhuma rota de disparo ativo deve existir aqui.
 */

export type EvolutionReadConfig = {
  baseUrl: string
  apiKey: string
  instanceName: string
}

export type DownloadedMedia = {
  base64: string
  mime: string
  fileName: string | null
}

export function resolveEvolutionConfig(instance: {
  instance_name: string
  evolution_base_url?: string | null
  evolution_api_key?: string | null
}): EvolutionReadConfig {
  const baseUrl = (instance.evolution_base_url?.trim() || process.env.EVOLUTION_BASE_URL?.trim() || '').replace(/\/+$/, '')
  const apiKey = instance.evolution_api_key?.trim() || process.env.EVOLUTION_API_KEY?.trim() || ''

  if (!baseUrl || !apiKey) {
    throw new Error(`Configuração Evolution ausente para instância "${instance.instance_name}".`)
  }

  return {
    baseUrl,
    apiKey,
    instanceName: instance.instance_name,
  }
}

/**
 * Baixa mídia (áudio) em base64 da Evolution usando a referência `key` + `message` salva no webhook.
 */
export async function downloadMediaFromEvolution(
  config: EvolutionReadConfig,
  mediaOrigin: { key: unknown; message: unknown },
  fetcher: typeof fetch = fetch,
): Promise<DownloadedMedia> {
  const url = `${config.baseUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(config.instanceName)}`
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      apikey: config.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: mediaOrigin, convertToMp4: false }),
    signal: AbortSignal.timeout(45_000),
  })

  if (!response.ok) {
    throw new Error(`Evolution falhou ao baixar mídia (${response.status})`)
  }

  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null
  const base64 = typeof body?.base64 === 'string' ? body.base64.trim() : ''
  if (!base64) {
    throw new Error('Evolution retornou mídia sem conteúdo base64')
  }

  return {
    base64,
    mime: typeof body?.mimetype === 'string' && body.mimetype.trim() ? body.mimetype.trim() : 'audio/ogg',
    fileName: typeof body?.fileName === 'string' ? body.fileName : null,
  }
}

/** Consulta somente leitura do estado de conexão da instância. */
export async function checkInstanceConnection(
  config: EvolutionReadConfig,
  fetcher: typeof fetch = fetch,
): Promise<{ connected: boolean; state: string }> {
  const url = `${config.baseUrl}/instance/connectionState/${encodeURIComponent(config.instanceName)}`
  const response = await fetcher(url, {
    method: 'GET',
    headers: { apikey: config.apiKey },
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    return { connected: false, state: `http_${response.status}` }
  }

  const body = (await response.json().catch(() => null)) as { instance?: { state?: string }; state?: string } | null
  const state = String(body?.instance?.state ?? body?.state ?? 'unknown').toLowerCase()
  return { connected: state === 'open', state }
}

export type EvolutionChatSummary = {
  remoteJid: string
  remoteJidAlt?: string | null
  pushName: string | null
  updatedAt: string | null
  lastMessageTimestamp: number | null
}

function extractRecords(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
  }
  if (!raw || typeof raw !== 'object') return []
  const obj = raw as { messages?: { records?: unknown[] }; records?: unknown[]; data?: unknown[] }
  const list = obj.messages?.records ?? obj.records ?? obj.data ?? []
  return Array.isArray(list)
    ? list.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    : []
}

/** Lista chats somente leitura via Evolution API (`/chat/findChats`). */
export async function fetchEvolutionChats(
  config: EvolutionReadConfig,
  options: { limit?: number; fetcher?: typeof fetch } = {},
): Promise<EvolutionChatSummary[]> {
  const fetcher = options.fetcher ?? fetch
  const url = `${config.baseUrl}/chat/findChats/${encodeURIComponent(config.instanceName)}`
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      apikey: config.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ where: {}, limit: options.limit ?? 200 }),
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok) {
    throw new Error(`Evolution falhou em /chat/findChats (${response.status})`)
  }

  const raw = await response.json().catch(() => null)
  const records = extractRecords(raw)
  const chats: EvolutionChatSummary[] = []

  for (const r of records) {
    const remoteJid = typeof r.remoteJid === 'string' ? r.remoteJid.trim() : ''
    if (!remoteJid) continue
    const lastMsg = r.lastMessage as Record<string, unknown> | undefined
    const lastKey = lastMsg?.key as Record<string, unknown> | undefined
    const altRaw = lastKey?.remoteJidAlt ?? lastKey?.senderPn ?? null
    const remoteJidAlt = typeof altRaw === 'string' && altRaw.trim() ? altRaw.trim() : null
    const tsRaw = lastMsg?.messageTimestamp
    const tsNum = typeof tsRaw === 'string' ? Number(tsRaw) : typeof tsRaw === 'number' ? tsRaw : NaN
    const rawPush =
      (typeof r.pushName === 'string' && r.pushName.trim()) ||
      (lastKey?.fromMe !== true && typeof lastMsg?.pushName === 'string' && lastMsg.pushName.trim()) ||
      null
    const pushName = rawPush && !/^(voc[eê]|you)$/i.test(rawPush) ? rawPush : null

    chats.push({
      remoteJid,
      remoteJidAlt,
      pushName,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null,
      lastMessageTimestamp: Number.isFinite(tsNum) && tsNum > 0 ? tsNum : null,
    })
  }

  return chats
}

/** Lista mensagens de um chat somente leitura via Evolution API (`/chat/findMessages`). */
export async function fetchEvolutionMessages(
  config: EvolutionReadConfig,
  remoteJid: string,
  options: { limit?: number; fetcher?: typeof fetch } = {},
): Promise<Record<string, unknown>[]> {
  const fetcher = options.fetcher ?? fetch
  const url = `${config.baseUrl}/chat/findMessages/${encodeURIComponent(config.instanceName)}`
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      apikey: config.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      where: { key: { remoteJid } },
      limit: options.limit ?? 30,
    }),
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok) {
    throw new Error(`Evolution falhou em /chat/findMessages (${response.status})`)
  }

  const raw = await response.json().catch(() => null)
  return extractRecords(raw)
}
