/**
 * Coletor incremental multi-tenant (estritamente isolado por client_id).
 *
 * Passo A do pipeline: 0 tokens de IA.
 * - Transcreve áudios pendentes do cliente (opcional).
 * - Atualiza Taxa de Execução e Taxa de Reengajamento dos lotes entregues.
 * - Verifica saúde das instâncias Evolution do cliente.
 * - Decide `shouldAudit` para evitar chamadas desnecessárias à IA quando não há movimento.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { checkInstanceConnection, resolveEvolutionConfig } from '../evolution/client.js'
import { buildWaLink } from '../lib/phone.js'
import { transcribePendingAudios, type TranscriptionRunSummary } from '../transcription/service.js'
import {
  computeBrtCivilWindowStart,
  computeConversationMetrics,
  computeDailyEntriesBrt,
  didConversationFlow,
  evaluateFollowupExecution,
  resolveAcquisitionChannel,
  type AcquisitionChannel,
  type DeliveredFollowupItem,
  type MinimalMessage,
} from './execution-metrics.js'

export type CollectClientOptions = {
  clientSlug: string
  days?: number
  force?: boolean
  skipEvolution?: boolean
  skipTranscribe?: boolean
  maxMessagesPerConversation?: number
}

type ClientRow = {
  id: string
  name: string
  slug: string
  status: string
  ticket_medio_cents: number
  whatsapp_group_entrega: string | null
  briefing: Record<string, unknown>
}

type InstanceRow = {
  id: string
  instance_name: string
  evolution_base_url: string | null
  evolution_api_key: string | null
  connection_status: string
  last_seen_at: string | null
}

type ConversationRow = {
  id: string
  remote_jid: string
  phone_e164: string | null
  contact_name: string | null
  lead_source: string | null
  ad_context: Record<string, unknown> | null
  is_commercial_lead: boolean | null
  temperature: string | null
  funnel_stage: string | null
  contact_status: string
  first_inbound_at: string | null
  first_response_at: string | null
  last_inbound_at: string | null
  last_outbound_at: string | null
  last_message_at: string | null
}

type RecommendationRow = {
  id: string
  slug_key: string
  category: string
  title: string
  recommendation: string
  status: string
  times_suggested: number
  evidence_notes: string | null
  last_checked_at: string
  created_at: string
}

type RecentReportRow = {
  id: string
  period_type: string
  period_start: string
  period_end: string
  metrics: Record<string, unknown>
  objections: unknown[]
  highlights: Record<string, unknown>
  created_at: string
}

type MessageRow = {
  id: string
  conversation_id: string
  from_me: boolean
  msg_type: string
  text_content: string | null
  transcription_status: string
  occurred_at: string
}

type BatchRow = {
  id: string
  batch_date: string
  delivered_at: string | null
}

type FollowupItemRow = {
  id: string
  batch_id: string
  conversation_id: string
  executed: boolean
  executed_at: string | null
  reengaged: boolean
  reengaged_at: string | null
  recovered_value_cents: number | null
}

export async function collectClientAuditData(
  db: SupabaseClient,
  options: CollectClientOptions,
) {
  const now = new Date()
  const days = Math.max(1, options.days ?? 3)
  const maxMsgs = Math.max(5, options.maxMessagesPerConversation ?? 25)
  const sinceDate = computeBrtCivilWindowStart(now, days)
  const sinceIso = sinceDate.toISOString()

  const { data: clientData, error: clientErr } = await db
    .from('clients')
    .select('id,name,slug,status,ticket_medio_cents,whatsapp_group_entrega,briefing')
    .eq('slug', options.clientSlug)
    .maybeSingle()

  if (clientErr) throw clientErr
  if (!clientData) throw new Error(`Cliente "${options.clientSlug}" não encontrado.`)
  const client = clientData as ClientRow

  // Transcreve áudios pendentes apenas deste client_id antes de montar o contexto
  let transcription: TranscriptionRunSummary | null = null
  if (!options.skipTranscribe) {
    transcription = await transcribePendingAudios(db, { clientId: client.id, limit: 50 })
  }

  const [instancesRes, recentReportsRes, recommendationsRes, batchesRes, conversationsRes] = await Promise.all([
    db
      .from('whatsapp_instances')
      .select('id,instance_name,evolution_base_url,evolution_api_key,connection_status,last_seen_at')
      .eq('client_id', client.id),
    db
      .from('audit_reports')
      .select('id,period_type,period_start,period_end,metrics,objections,highlights,created_at')
      .eq('client_id', client.id)
      .order('created_at', { ascending: false })
      .limit(3),
    db
      .from('audit_recommendations')
      .select('id,slug_key,category,title,recommendation,status,times_suggested,evidence_notes,last_checked_at,created_at')
      .eq('client_id', client.id)
      .order('updated_at', { ascending: false })
      .limit(50),
    db
      .from('followup_batches')
      .select('id,batch_date,delivered_at')
      .eq('client_id', client.id)
      .eq('status', 'entregue')
      .not('delivered_at', 'is', null)
      .gte('delivered_at', new Date(now.getTime() - 14 * 86_400_000).toISOString())
      .order('delivered_at', { ascending: false }),
    db
      .from('conversations')
      .select(
        'id,remote_jid,phone_e164,contact_name,lead_source,ad_context,is_commercial_lead,temperature,funnel_stage,contact_status,first_inbound_at,first_response_at,last_inbound_at,last_outbound_at,last_message_at',
      )
      .eq('client_id', client.id)
      .gte('last_message_at', sinceIso)
      .order('last_message_at', { ascending: false })
      .limit(250),
  ])

  if (instancesRes.error) throw instancesRes.error
  if (recentReportsRes.error) throw recentReportsRes.error
  if (recommendationsRes.error) throw recommendationsRes.error
  if (batchesRes.error) throw batchesRes.error
  if (conversationsRes.error) throw conversationsRes.error

  const instances = (instancesRes.data ?? []) as InstanceRow[]
  const recentReports = (recentReportsRes.data ?? []) as RecentReportRow[]
  const previousRecommendations = (recommendationsRes.data ?? []) as RecommendationRow[]
  const lastAuditAt = recentReports[0]?.created_at ?? null
  const batches = (batchesRes.data ?? []) as BatchRow[]
  const conversations = (conversationsRes.data ?? []) as ConversationRow[]

  // 1. Auditoria determinística de Taxa de Execução e Reengajamento
  let followupItems: DeliveredFollowupItem[] = []
  if (batches.length > 0) {
    const batchDeliveredMap = new Map(batches.map(b => [b.id, b.delivered_at as string]))
    const { data: itemsData, error: itemsErr } = await db
      .from('followup_items')
      .select('id,batch_id,conversation_id,executed,executed_at,reengaged,reengaged_at,recovered_value_cents')
      .eq('client_id', client.id)
      .in('batch_id', batches.map(b => b.id))

    if (itemsErr) throw itemsErr
    followupItems = ((itemsData ?? []) as FollowupItemRow[]).map(row => ({
      id: row.id,
      batchId: row.batch_id,
      conversationId: row.conversation_id,
      deliveredAt: batchDeliveredMap.get(row.batch_id) ?? sinceIso,
      executed: row.executed,
      executedAt: row.executed_at,
      reengaged: row.reengaged,
      reengagedAt: row.reengaged_at,
      recoveredValueCents: row.recovered_value_cents,
    }))
  }

  const auditConvIds = Array.from(new Set(followupItems.map(i => i.conversationId)))
  const executionMessages: MinimalMessage[] = []
  if (auditConvIds.length > 0) {
    const earliestDelivery = followupItems
      .map(i => i.deliveredAt)
      .sort()[0] ?? sinceIso

    const { data: execMsgs, error: execMsgsErr } = await db
      .from('messages')
      .select('conversation_id,from_me,occurred_at')
      .eq('client_id', client.id)
      .in('conversation_id', auditConvIds)
      .gte('occurred_at', earliestDelivery)
      .order('occurred_at', { ascending: true })

    if (execMsgsErr) throw execMsgsErr
    for (const row of execMsgs ?? []) {
      executionMessages.push({
        conversationId: String(row.conversation_id),
        fromMe: Boolean(row.from_me),
        occurredAt: String(row.occurred_at),
      })
    }
  }

  const executionAudit = evaluateFollowupExecution(followupItems, executionMessages)

  // Persiste atualizações de execução/reengajamento no banco
  for (const update of executionAudit.updates) {
    const { error } = await db
      .from('followup_items')
      .update({
        executed: update.executed,
        executed_at: update.executedAt,
        reengaged: update.reengaged,
        reengaged_at: update.reengagedAt,
      })
      .eq('id', update.id)
      .eq('client_id', client.id)
    if (error) throw error
  }

  for (const batchSummary of executionAudit.byBatch) {
    const { batchId, ...metrics } = batchSummary
    const { error } = await db
      .from('followup_batches')
      .update({ summary_metrics: metrics })
      .eq('id', batchId)
      .eq('client_id', client.id)
    if (error) throw error
  }

  // 2. Decisão incremental (`shouldAudit`): economiza 100% dos tokens quando não há movimento
  const lastAuditMs = lastAuditAt ? Date.parse(lastAuditAt) : 0
  const conversationsWithNewActivity = conversations.filter(
    c => c.last_message_at && Date.parse(c.last_message_at) > lastAuditMs,
  ).length

  const shouldAudit =
    Boolean(options.force) ||
    !lastAuditAt ||
    conversationsWithNewActivity > 0 ||
    executionAudit.updates.length > 0

  // 3. Saúde das instâncias Evolution (somente leitura)
  const instanceHealth: {
    instanceName: string
    connected: boolean
    state: string
    dbStatus: string
  }[] = []

  if (!options.skipEvolution) {
    for (const inst of instances) {
      try {
        const cfg = resolveEvolutionConfig(inst)
        const status = await checkInstanceConnection(cfg)
        instanceHealth.push({
          instanceName: inst.instance_name,
          connected: status.connected,
          state: status.state,
          dbStatus: inst.connection_status,
        })
      } catch {
        instanceHealth.push({
          instanceName: inst.instance_name,
          connected: false,
          state: 'config_error',
          dbStatus: inst.connection_status,
        })
      }
    }
  }

  // 4. Métricas objetivas das conversas da janela (volume por origem Instagram Ads vs Facebook Ads vs Orgânico)
  const sinceMs = sinceDate.getTime()
  const convChannels = new Map<string, AcquisitionChannel>(
    conversations.map(c => [c.id, resolveAcquisitionChannel(c.lead_source, c.ad_context)]),
  )
  const instagramAdsCount = conversations.filter(c => convChannels.get(c.id) === 'instagram_ads').length
  const facebookAdsCount = conversations.filter(c => convChannels.get(c.id) === 'facebook_ads').length
  const metaAdsCount = instagramAdsCount + facebookAdsCount
  const newContactsInWindow = conversations.filter(
    c => c.first_inbound_at && Date.parse(c.first_inbound_at) >= sinceMs,
  ).length
  const contactsBySource = {
    totalContactsInWindow: conversations.length,
    metaAds: metaAdsCount,
    instagramAds: instagramAdsCount,
    facebookAds: facebookAdsCount,
    organicOrOther: conversations.length - metaAdsCount,
    newContactsInWindow,
    returningContactsInWindow: Math.max(0, conversations.length - newContactsInWindow),
  }

  const dailyEntries = computeDailyEntriesBrt(
    conversations.map(c => ({
      entryAt: c.first_inbound_at ?? c.last_message_at,
      channel: convChannels.get(c.id) ?? 'organico',
    })),
    sinceDate,
    now,
  )

  const conversationMetrics = computeConversationMetrics(
    conversations.map(c => ({
      firstInboundAt: c.first_inbound_at,
      firstResponseAt: c.first_response_at,
      lastInboundAt: c.last_inbound_at,
      lastOutboundAt: c.last_outbound_at,
      contactStatus: c.contact_status,
    })),
    now,
  )

  // 5. Detalhamento das conversas somente se `shouldAudit = true`
  const detailedConversations: {
    conversationId: string
    contactName: string | null
    phoneE164: string | null
    waLink: string | null
    leadSource: string
    acquisitionChannel: AcquisitionChannel
    conversationFlowed: boolean
    adContext: Record<string, unknown> | null
    isCommercialLead: boolean | null
    temperature: string | null
    funnelStage: string | null
    contactStatus: string
    firstInboundAt: string | null
    firstResponseAt: string | null
    hoursSinceLastInbound: number | null
    lastMessageAt: string | null
    messagesInWindowCount: number
    messages: {
      fromMe: boolean
      msgType: string
      text: string
      occurredAt: string
    }[]
  }[] = []

  const channelEngagementMap: Record<AcquisitionChannel, { total: number; flowed: number; ratePct: number }> = {
    instagram_ads: { total: 0, flowed: 0, ratePct: 0 },
    facebook_ads: { total: 0, flowed: 0, ratePct: 0 },
    organico: { total: 0, flowed: 0, ratePct: 0 },
  }

  if (shouldAudit && conversations.length > 0) {
    for (const conv of conversations) {
      const { data: msgRows, error: msgErr } = await db
        .from('messages')
        .select('id,conversation_id,from_me,msg_type,text_content,transcription_status,occurred_at')
        .eq('client_id', client.id)
        .eq('conversation_id', conv.id)
        .order('occurred_at', { ascending: false })
        .limit(maxMsgs)

      if (msgErr) throw msgErr

      const ordered = ((msgRows ?? []) as MessageRow[]).reverse()
      const messagesInWindowCount = ordered.filter(m => Date.parse(m.occurred_at) >= sinceMs).length
      const lastInMs = conv.last_inbound_at ? Date.parse(conv.last_inbound_at) : NaN
      const hoursSinceLastInbound = Number.isFinite(lastInMs)
        ? Math.round(((now.getTime() - lastInMs) / 3_600_000) * 10) / 10
        : null

      const acquisitionChannel = convChannels.get(conv.id) ?? 'organico'
      const conversationFlowed = didConversationFlow(ordered.map(m => ({ fromMe: m.from_me })))
      channelEngagementMap[acquisitionChannel].total += 1
      if (conversationFlowed) channelEngagementMap[acquisitionChannel].flowed += 1

      detailedConversations.push({
        conversationId: conv.id,
        contactName: conv.contact_name,
        phoneE164: conv.phone_e164,
        waLink: buildWaLink(conv.phone_e164),
        leadSource: conv.lead_source ?? 'organico',
        acquisitionChannel,
        conversationFlowed,
        adContext: conv.ad_context ?? null,
        isCommercialLead: conv.is_commercial_lead,
        temperature: conv.temperature,
        funnelStage: conv.funnel_stage,
        contactStatus: conv.contact_status,
        firstInboundAt: conv.first_inbound_at,
        firstResponseAt: conv.first_response_at,
        hoursSinceLastInbound,
        lastMessageAt: conv.last_message_at,
        messagesInWindowCount,
        messages: ordered.map(m => ({
          fromMe: m.from_me,
          msgType: m.msg_type,
          text:
            m.msg_type === 'audio'
              ? m.text_content
                ? `[ÁUDIO TRANSCRITO]: ${m.text_content}`
                : `[ÁUDIO ${m.transcription_status.toUpperCase()}]`
              : m.text_content ?? `[${m.msg_type.toUpperCase()}]`,
          occurredAt: m.occurred_at,
        })),
      })
    }
  }

  for (const ch of ['instagram_ads', 'facebook_ads', 'organico'] as const) {
    const entry = channelEngagementMap[ch]
    entry.ratePct = entry.total > 0 ? Math.round((entry.flowed / entry.total) * 1000) / 10 : 0
  }

  return {
    generatedAt: now.toISOString(),
    windowDays: days,
    sinceIso,
    shouldAudit,
    skipReason: shouldAudit ? null : 'sem_novas_mensagens_ou_atualizacoes_de_execucao',
    lastAuditAt,
    conversationsWithNewActivity,
    client: {
      id: client.id,
      name: client.name,
      slug: client.slug,
      status: client.status,
      ticketMedioCents: client.ticket_medio_cents,
      whatsappGroupEntrega: client.whatsapp_group_entrega,
      briefing: client.briefing,
    },
    transcription,
    instanceHealth,
    contactsBySource,
    dailyEntries,
    channelEngagement: channelEngagementMap,
    conversationMetrics,
    executionAudit: {
      overall: executionAudit.overall,
      byBatch: executionAudit.byBatch,
      updatedItemsCount: executionAudit.updates.length,
    },
    previousRecommendations: previousRecommendations.map(r => ({
      slugKey: r.slug_key,
      category: r.category,
      title: r.title,
      recommendation: r.recommendation,
      status: r.status,
      timesSuggested: r.times_suggested,
      evidenceNotes: r.evidence_notes,
      lastCheckedAt: r.last_checked_at,
    })),
    recentAuditSummaries: recentReports.map(r => ({
      reportId: r.id,
      periodType: r.period_type,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      metrics: r.metrics,
      objections: r.objections,
      highlights: r.highlights,
      createdAt: r.created_at,
    })),
    conversations: detailedConversations,
  }
}
