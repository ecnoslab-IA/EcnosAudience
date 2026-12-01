/**
 * Sincronização passiva (somente leitura) da Evolution API para o Supabase.
 *
 * Ideal para instâncias que já possuem outro webhook configurado (ex.: `business`),
 * permitindo auditar conversas sem alterar nem interferir no webhook existente.
 *
 * Regras invioláveis preservadas:
 * - 100% passivo (zero envio de mensagens).
 * - Grupos (@g.us), broadcasts e números na `client_blacklist` descartados ANTES de gravar.
 * - Isolamento estrito por `client_id`.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeBrtCivilWindowStart } from '../collector/execution-metrics.js'
import { isGroupOrBroadcastJid, isPhoneBlacklisted, normalizePhoneE164 } from '../lib/phone.js'
import {
  checkInstanceConnection,
  fetchEvolutionChats,
  fetchEvolutionMessages,
  resolveEvolutionConfig,
  type EvolutionChatSummary,
  type EvolutionReadConfig,
} from './client.js'
import {
  createSupabaseWebhookRepository,
  type WebhookRepository,
} from './webhook-handler.js'
import { interpretarEventoEvolution } from './webhook-parser.js'

export type SyncClientOptions = {
  clientSlug: string
  days?: number
  maxChats?: number
  messagesPerChat?: number
  now?: () => Date
  deps?: {
    checkConnection?: typeof checkInstanceConnection
    fetchChats?: typeof fetchEvolutionChats
    fetchMessages?: typeof fetchEvolutionMessages
  }
}

export type SyncClientSummary = {
  clientSlug: string
  clientId: string
  windowDays: number
  instancesSynced: number
  chatsScanned: number
  chatsInWindow: number
  chatsSkippedGroupOrBroadcast: number
  chatsSkippedBlacklisted: number
  conversationsUpserted: number
  messagesInserted: number
  messagesDuplicate: number
  audiosQueued: number
}

function chatActivityMs(chat: EvolutionChatSummary): number {
  const fromTs = chat.lastMessageTimestamp ? chat.lastMessageTimestamp * 1000 : NaN
  const fromUpdated = chat.updatedAt ? Date.parse(chat.updatedAt) : NaN
  if (Number.isFinite(fromTs) && Number.isFinite(fromUpdated)) return Math.max(fromTs, fromUpdated)
  if (Number.isFinite(fromTs)) return fromTs
  if (Number.isFinite(fromUpdated)) return fromUpdated
  return 0
}

function maxIso(a: string | null, b: string): string {
  if (!a) return b
  return Date.parse(b) >= Date.parse(a) ? b : a
}

function minIso(a: string | null, b: string): string {
  if (!a) return b
  return Date.parse(b) <= Date.parse(a) ? b : a
}

export async function syncInstanceMessages(params: {
  clientId: string
  instanceId: string
  instanceName: string
  evoConfig: EvolutionReadConfig
  blacklist: string[]
  repo: WebhookRepository
  sinceMs: number
  maxChats: number
  messagesPerChat: number
  nowIso: string
  checkConnection: typeof checkInstanceConnection
  fetchChats: typeof fetchEvolutionChats
  fetchMessages: typeof fetchEvolutionMessages
}) {
  const {
    clientId,
    instanceId,
    instanceName,
    evoConfig,
    blacklist,
    repo,
    sinceMs,
    maxChats,
    messagesPerChat,
    nowIso,
    checkConnection,
    fetchChats,
    fetchMessages,
  } = params

  const stats = {
    chatsScanned: 0,
    chatsInWindow: 0,
    chatsSkippedGroupOrBroadcast: 0,
    chatsSkippedBlacklisted: 0,
    conversationsUpserted: 0,
    messagesInserted: 0,
    messagesDuplicate: 0,
    audiosQueued: 0,
  }

  const conn = await checkConnection(evoConfig)
  await repo.updateInstanceConnection(instanceId, conn.state, nowIso)

  const chats = await fetchChats(evoConfig, { limit: Math.max(maxChats * 2, 200) })
  stats.chatsScanned = chats.length

  const inWindowChats = chats
    .filter(chat => {
      if (isGroupOrBroadcastJid(chat.remoteJid)) {
        stats.chatsSkippedGroupOrBroadcast += 1
        return false
      }
      const activity = chatActivityMs(chat)
      return activity === 0 || activity >= sinceMs
    })
    .sort((a, b) => chatActivityMs(b) - chatActivityMs(a))
    .slice(0, maxChats)

  // Inclui automaticamente chats @lid pareados (mesmo antigos) cujos leads receberam follow-up na janela,
  // recuperando nome do contato, origem Meta Ads e first_inbound_at sem perder histórico.
  const selectedJids = new Set(inWindowChats.map(c => c.remoteJid))
  const activePhones = new Set(
    inWindowChats
      .map(c => normalizePhoneE164(c.remoteJid) ?? normalizePhoneE164(c.remoteJidAlt ?? null))
      .filter((p): p is string => Boolean(p)),
  )

  const companionLidChats = chats.filter(chat => {
    if (selectedJids.has(chat.remoteJid)) return false
    if (!chat.remoteJid.endsWith('@lid') || !chat.remoteJidAlt) return false
    const altPhone = normalizePhoneE164(chat.remoteJidAlt)
    return Boolean(altPhone && activePhones.has(altPhone))
  })

  const eligibleChats = [...inWindowChats, ...companionLidChats]
  stats.chatsInWindow = eligibleChats.length

  for (const chat of eligibleChats) {
    // 1ª barreira de Blacklist: ANTES mesmo de buscar mensagens do chat
    const chatPhone = normalizePhoneE164(chat.remoteJid)
    if (isPhoneBlacklisted(chatPhone, blacklist)) {
      stats.chatsSkippedBlacklisted += 1
      continue
    }

    const rawMessages = await fetchMessages(evoConfig, chat.remoteJid, { limit: messagesPerChat })
    const parsedEvents = rawMessages
      .map(raw =>
        interpretarEventoEvolution({
          event: 'messages.upsert',
          instance: instanceName,
          data: raw,
        }),
      )
      .filter((e): e is Extract<typeof e, { tipo: 'mensagem' }> => e.tipo === 'mensagem')
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())

    if (parsedEvents.length === 0) continue

    // Resolve melhor telefone/JID/LID disponível entre todas as mensagens do chat
    const resolvedRemoteJid =
      parsedEvents.find(e => e.phoneE164)?.remoteJid ?? parsedEvents[0]!.remoteJid
    const resolvedLidJid = parsedEvents.find(e => e.lidJid)?.lidJid
    const existing = await repo.findConversation(instanceId, resolvedRemoteJid, resolvedLidJid)
    const resolvedPhone =
      parsedEvents.find(e => e.phoneE164)?.phoneE164 ?? existing?.phone_e164 ?? chatPhone ?? null

    // 2ª barreira de Blacklist (cobre @lid resolvido via remoteJidAlt/senderPn) ANTES de gravar
    if (isPhoneBlacklisted(resolvedPhone, blacklist)) {
      stats.chatsSkippedBlacklisted += 1
      continue
    }

    let firstInboundAt = existing?.first_inbound_at ?? null
    let firstResponseAt = existing?.first_response_at ?? null
    let lastInboundAt = existing?.last_inbound_at ?? null
    let lastOutboundAt = existing?.last_outbound_at ?? null
    let lastMessageAt = existing?.last_message_at ?? parsedEvents[0]!.occurredAt.toISOString()
    let contactName = existing?.contact_name ?? chat.pushName ?? null
    if (contactName && /^(voc[eê]|you)$/i.test(contactName.trim())) contactName = null
    const metaAdsEvent = parsedEvents.find(e => e.leadSource === 'meta_ads')

    for (const evt of parsedEvents) {
      const occurredIso = evt.occurredAt.toISOString()
      if (!evt.fromMe) {
        firstInboundAt = minIso(firstInboundAt, occurredIso)
        lastInboundAt = maxIso(lastInboundAt, occurredIso)
        if (!contactName && evt.contactName) contactName = evt.contactName
      } else {
        lastOutboundAt = maxIso(lastOutboundAt, occurredIso)
        if (!firstResponseAt && firstInboundAt && Date.parse(occurredIso) >= Date.parse(firstInboundAt)) {
          firstResponseAt = occurredIso
        }
      }
      lastMessageAt = maxIso(lastMessageAt, occurredIso)
    }

    const conversation = await repo.upsertConversation({
      ...(existing ? { id: existing.id } : {}),
      client_id: clientId,
      instance_id: instanceId,
      remote_jid: resolvedPhone ? resolvedRemoteJid : existing?.remote_jid ?? resolvedRemoteJid,
      lid_jid: resolvedLidJid ?? existing?.lid_jid ?? null,
      phone_e164: resolvedPhone,
      contact_name: contactName,
      ...(metaAdsEvent
        ? { lead_source: 'meta_ads', ad_context: metaAdsEvent.adContext ?? existing?.ad_context ?? null }
        : {}),
      first_inbound_at: firstInboundAt,
      first_response_at: firstResponseAt,
      last_inbound_at: lastInboundAt,
      last_outbound_at: lastOutboundAt,
      last_message_at: lastMessageAt,
    })
    stats.conversationsUpserted += 1

    for (const evt of parsedEvents) {
      const res = await repo.insertMessageIdempotent({
        client_id: clientId,
        conversation_id: conversation.id,
        instance_id: instanceId,
        external_id: evt.externalId,
        from_me: evt.fromMe,
        msg_type: evt.msgType,
        text_content: evt.textContent || null,
        media_mime: evt.mediaMime,
        media_origin: evt.mediaOrigin ?? null,
        transcription_status: evt.msgType === 'audio' ? 'pendente' : 'na',
        quoted_external_id: evt.quotedExternalId ?? null,
        occurred_at: evt.occurredAt.toISOString(),
      })

      if (res.inserted) {
        stats.messagesInserted += 1
        if (evt.msgType === 'audio') stats.audiosQueued += 1
      } else {
        stats.messagesDuplicate += 1
      }
    }

    // Recalcula first_inbound_at e first_response_at sobre toda a linha do tempo unificada
    // (evita distorção quando a Evolution separa @lid e @s.whatsapp.net em chats distintos).
    if (repo.recomputeConversationTimestamps) {
      await repo.recomputeConversationTimestamps(clientId, conversation.id)
    }
  }

  return stats
}

export async function syncClientFromEvolution(
  db: SupabaseClient,
  options: SyncClientOptions,
): Promise<SyncClientSummary> {
  const now = options.now ?? (() => new Date())
  const nowDate = now()
  const days = Math.max(1, options.days ?? 3)
  const maxChats = Math.max(1, options.maxChats ?? 100)
  const messagesPerChat = Math.max(5, options.messagesPerChat ?? 30)
  const sinceMs = computeBrtCivilWindowStart(nowDate, days).getTime()

  const { data: client, error: clientErr } = await db
    .from('clients')
    .select('id,slug,name')
    .eq('slug', options.clientSlug)
    .maybeSingle()

  if (clientErr) throw clientErr
  if (!client) throw new Error(`Cliente "${options.clientSlug}" não encontrado.`)

  const repo = createSupabaseWebhookRepository(db)
  const [instancesRes, blacklist] = await Promise.all([
    db
      .from('whatsapp_instances')
      .select('id,instance_name,evolution_base_url,evolution_api_key')
      .eq('client_id', client.id),
    repo.listClientBlacklist(String(client.id)),
  ])

  if (instancesRes.error) throw instancesRes.error
  const instances = (instancesRes.data ?? []) as {
    id: string
    instance_name: string
    evolution_base_url: string | null
    evolution_api_key: string | null
  }[]

  const summary: SyncClientSummary = {
    clientSlug: String(client.slug),
    clientId: String(client.id),
    windowDays: days,
    instancesSynced: 0,
    chatsScanned: 0,
    chatsInWindow: 0,
    chatsSkippedGroupOrBroadcast: 0,
    chatsSkippedBlacklisted: 0,
    conversationsUpserted: 0,
    messagesInserted: 0,
    messagesDuplicate: 0,
    audiosQueued: 0,
  }

  for (const inst of instances) {
    const evoConfig = resolveEvolutionConfig(inst)
    const stats = await syncInstanceMessages({
      clientId: String(client.id),
      instanceId: inst.id,
      instanceName: inst.instance_name,
      evoConfig,
      blacklist,
      repo,
      sinceMs,
      maxChats,
      messagesPerChat,
      nowIso: nowDate.toISOString(),
      checkConnection: options.deps?.checkConnection ?? checkInstanceConnection,
      fetchChats: options.deps?.fetchChats ?? fetchEvolutionChats,
      fetchMessages: options.deps?.fetchMessages ?? fetchEvolutionMessages,
    })

    summary.instancesSynced += 1
    summary.chatsScanned += stats.chatsScanned
    summary.chatsInWindow += stats.chatsInWindow
    summary.chatsSkippedGroupOrBroadcast += stats.chatsSkippedGroupOrBroadcast
    summary.chatsSkippedBlacklisted += stats.chatsSkippedBlacklisted
    summary.conversationsUpserted += stats.conversationsUpserted
    summary.messagesInserted += stats.messagesInserted
    summary.messagesDuplicate += stats.messagesDuplicate
    summary.audiosQueued += stats.audiosQueued
  }

  return summary
}
