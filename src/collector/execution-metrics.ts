/**
 * Cálculos determinísticos (0 tokens de IA) para:
 * 1. Auditoria de Execução ("Controle de Disciplina") e Reengajamento.
 * 2. Métricas objetivas de atendimento (tempo médio de 1ª resposta, leads sem retorno).
 */

export type DeliveredFollowupItem = {
  id: string
  batchId: string
  conversationId: string
  deliveredAt: string
  executed: boolean
  executedAt: string | null
  reengaged: boolean
  reengagedAt: string | null
  recoveredValueCents: number | null
}

export type MinimalMessage = {
  conversationId: string
  fromMe: boolean
  occurredAt: string
}

export type FollowupItemUpdate = {
  id: string
  batchId: string
  executed: boolean
  executedAt: string | null
  reengaged: boolean
  reengagedAt: string | null
}

export type ExecutionAuditSummary = {
  totalSuggested: number
  totalExecuted: number
  totalPendingExecution: number
  executionRate: number
  totalReengaged: number
  reengagementRate: number
  recoveredValueCents: number
}

export type BatchExecutionSummary = ExecutionAuditSummary & {
  batchId: string
}

export type ExecutionAuditResult = {
  overall: ExecutionAuditSummary
  byBatch: BatchExecutionSummary[]
  updates: FollowupItemUpdate[]
}

function roundRate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0
  return Math.round((numerator / denominator) * 10_000) / 100
}

function summarizeItems(
  items: { executed: boolean; reengaged: boolean; recoveredValueCents: number | null }[],
): ExecutionAuditSummary {
  const totalSuggested = items.length
  const totalExecuted = items.filter(i => i.executed).length
  const totalReengaged = items.filter(i => i.reengaged).length
  const recoveredValueCents = items.reduce((acc, i) => acc + (i.recoveredValueCents ?? 0), 0)

  return {
    totalSuggested,
    totalExecuted,
    totalPendingExecution: totalSuggested - totalExecuted,
    executionRate: roundRate(totalExecuted, totalSuggested),
    totalReengaged,
    reengagementRate: roundRate(totalReengaged, totalExecuted),
    recoveredValueCents,
  }
}

/**
 * Cruza itens sugeridos em lotes entregues (`status = 'entregue'`) com as mensagens
 * posteriores de cada conversa:
 * - `executed = true`: houve `from_me = true` após `deliveredAt`.
 * - `reengaged = true`: houve `from_me = false` após `executedAt`.
 */
export function evaluateFollowupExecution(
  items: DeliveredFollowupItem[],
  messages: MinimalMessage[],
): ExecutionAuditResult {
  const msgsByConversation = new Map<string, { fromMe: boolean; ts: number; iso: string }[]>()

  for (const m of messages) {
    const ts = Date.parse(m.occurredAt)
    if (!Number.isFinite(ts)) continue
    const list = msgsByConversation.get(m.conversationId) ?? []
    list.push({ fromMe: m.fromMe, ts, iso: m.occurredAt })
    msgsByConversation.set(m.conversationId, list)
  }

  for (const list of msgsByConversation.values()) {
    list.sort((a, b) => a.ts - b.ts)
  }

  const updates: FollowupItemUpdate[] = []
  const evaluated: {
    batchId: string
    executed: boolean
    reengaged: boolean
    recoveredValueCents: number | null
  }[] = []

  for (const item of items) {
    const deliveredMs = Date.parse(item.deliveredAt)
    const convMsgs = msgsByConversation.get(item.conversationId) ?? []

    let executed = item.executed
    let executedAt = item.executedAt

    if (!executed && Number.isFinite(deliveredMs)) {
      const firstOutboundAfterDelivery = convMsgs.find(m => m.fromMe && m.ts > deliveredMs)
      if (firstOutboundAfterDelivery) {
        executed = true
        executedAt = firstOutboundAfterDelivery.iso
      }
    }

    let reengaged = item.reengaged
    let reengagedAt = item.reengagedAt
    const executedMs = executedAt ? Date.parse(executedAt) : NaN

    if (executed && !reengaged && Number.isFinite(executedMs)) {
      const firstInboundAfterExecution = convMsgs.find(m => !m.fromMe && m.ts > executedMs)
      if (firstInboundAfterExecution) {
        reengaged = true
        reengagedAt = firstInboundAfterExecution.iso
      }
    }

    if (
      executed !== item.executed ||
      executedAt !== item.executedAt ||
      reengaged !== item.reengaged ||
      reengagedAt !== item.reengagedAt
    ) {
      updates.push({
        id: item.id,
        batchId: item.batchId,
        executed,
        executedAt,
        reengaged,
        reengagedAt,
      })
    }

    evaluated.push({
      batchId: item.batchId,
      executed,
      reengaged,
      recoveredValueCents: item.recoveredValueCents,
    })
  }

  const batchGroups = new Map<string, typeof evaluated>()
  for (const row of evaluated) {
    const list = batchGroups.get(row.batchId) ?? []
    list.push(row)
    batchGroups.set(row.batchId, list)
  }

  const byBatch: BatchExecutionSummary[] = []
  for (const [batchId, group] of batchGroups.entries()) {
    byBatch.push({
      batchId,
      ...summarizeItems(group),
    })
  }

  return {
    overall: summarizeItems(evaluated),
    byBatch,
    updates,
  }
}

export type ConversationMetricInput = {
  firstInboundAt: string | null
  firstResponseAt: string | null
  lastInboundAt: string | null
  lastOutboundAt: string | null
  contactStatus: string
}

export type ConversationMetricsSummary = {
  totalConversations: number
  avgFirstResponseMinutes: number | null
  unansweredCount: number
  staleLeads24hCount: number
}

export function computeConversationMetrics(
  conversations: ConversationMetricInput[],
  now: Date = new Date(),
): ConversationMetricsSummary {
  const nowMs = now.getTime()
  const responseDeltasMinutes: number[] = []
  let unansweredCount = 0
  let staleLeads24hCount = 0

  for (const conv of conversations) {
    if (conv.firstInboundAt && conv.firstResponseAt) {
      const deltaMs = Date.parse(conv.firstResponseAt) - Date.parse(conv.firstInboundAt)
      if (Number.isFinite(deltaMs) && deltaMs >= 0) {
        responseDeltasMinutes.push(deltaMs / 60_000)
      }
    }

    if (conv.contactStatus === 'nao_contatar' || conv.contactStatus === 'encerrado') {
      continue
    }

    const lastInMs = conv.lastInboundAt ? Date.parse(conv.lastInboundAt) : NaN
    const lastOutMs = conv.lastOutboundAt ? Date.parse(conv.lastOutboundAt) : NaN

    const awaitingReply = Number.isFinite(lastInMs) && (!Number.isFinite(lastOutMs) || lastInMs > lastOutMs)
    if (awaitingReply) {
      unansweredCount += 1
      if (nowMs - lastInMs >= 24 * 3_600_000) {
        staleLeads24hCount += 1
      }
    }
  }

  const avgFirstResponseMinutes =
    responseDeltasMinutes.length > 0
      ? Math.round((responseDeltasMinutes.reduce((a, b) => a + b, 0) / responseDeltasMinutes.length) * 10) / 10
      : null

  return {
    totalConversations: conversations.length,
    avgFirstResponseMinutes,
    unansweredCount,
    staleLeads24hCount,
  }
}

/**
 * Calcula o início da janela civil em America/Sao_Paulo (UTC-3 fixo) para N dias inclusivos.
 * Ex.: Quarta 23:00 BRT com days=3 -> Segunda 00:00:00 BRT (Seg + Ter + Qua).
 * Ex.: Sábado 23:00 BRT com days=3 -> Quinta 00:00:00 BRT (Qui + Sex + Sáb).
 */
export function computeBrtCivilWindowStart(now: Date, days: number): Date {
  const safeDays = Math.max(1, Math.floor(days))
  const BRT_OFFSET_MS = 3 * 3_600_000
  const brtNow = new Date(now.getTime() - BRT_OFFSET_MS)
  const startOfTodayBrtUtcMs =
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate(), 0, 0, 0, 0) + BRT_OFFSET_MS
  return new Date(startOfTodayBrtUtcMs - (safeDays - 1) * 86_400_000)
}

export type AcquisitionChannel = 'instagram_ads' | 'facebook_ads' | 'organico'

/**
 * Distingue Instagram Ads vs Facebook Ads vs Orgânico a partir do `lead_source` e `ad_context`.
 */
export function resolveAcquisitionChannel(
  leadSource: string | null | undefined,
  adContext: Record<string, unknown> | null | undefined,
): AcquisitionChannel {
  if (leadSource === 'meta_ads') {
    const rawHints = [
      adContext?.sourceUrl,
      adContext?.mediaUrl,
      adContext?.sourceType,
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ')

    return /instagram\.com|ig_ads/i.test(rawHints) ? 'instagram_ads' : 'facebook_ads'
  }
  return 'organico'
}

/**
 * Considera que a conversa "fluiu" quando houve diálogo real além da 1ª saudação automática:
 * >= 2 mensagens do lead OU pelo menos 1 mensagem do lead após a 1ª resposta da empresa.
 */
export function didConversationFlow(
  messages: { fromMe: boolean; text?: string | null }[],
): boolean {
  let inboundCount = 0
  let seenOutbound = false
  for (const m of messages) {
    if (m.fromMe) {
      seenOutbound = true
    } else {
      inboundCount += 1
      if (inboundCount >= 2 || seenOutbound) return true
    }
  }
  return false
}

export type DailyEntryBucket = {
  dateKey: string
  label: string
  instagramAds: number
  facebookAds: number
  organic: number
  total: number
}

function toBrtDateKey(date: Date): { key: string; label: string } {
  const BRT_OFFSET_MS = 3 * 3_600_000
  const brt = new Date(date.getTime() - BRT_OFFSET_MS)
  const y = brt.getUTCFullYear()
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(brt.getUTCDate()).padStart(2, '0')
  return { key: `${y}-${m}-${d}`, label: `${d}/${m}` }
}

export function computeDailyEntriesBrt(
  conversations: { entryAt: string | null; channel: AcquisitionChannel }[],
  sinceDate: Date,
  now: Date = new Date(),
): DailyEntryBucket[] {
  const buckets = new Map<string, DailyEntryBucket>()
  const startDay = computeBrtCivilWindowStart(sinceDate, 1)
  const endDay = computeBrtCivilWindowStart(now, 1)

  for (let ms = startDay.getTime(); ms <= endDay.getTime(); ms += 86_400_000) {
    const { key, label } = toBrtDateKey(new Date(ms))
    buckets.set(key, {
      dateKey: key,
      label,
      instagramAds: 0,
      facebookAds: 0,
      organic: 0,
      total: 0,
    })
  }

  for (const conv of conversations) {
    if (!conv.entryAt) continue
    const ts = Date.parse(conv.entryAt)
    if (!Number.isFinite(ts)) continue
    const { key } = toBrtDateKey(new Date(ts))
    const bucket = buckets.get(key)
    if (!bucket) continue

    if (conv.channel === 'instagram_ads') bucket.instagramAds += 1
    else if (conv.channel === 'facebook_ads') bucket.facebookAds += 1
    else bucket.organic += 1
    bucket.total += 1
  }

  return [...buckets.values()]
}
