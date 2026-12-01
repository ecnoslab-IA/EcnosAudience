import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileBarChart2,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  buildDailyEntriesBrt,
  computeBrtCivilWindowStart,
  formatCurrencyBrl,
  formatDateTimeBr,
  formatMinutesHuman,
  maskPhoneLgpd,
  resolveAcquisitionChannel,
} from '../lib/format'
import type {
  AcquisitionChannel,
  AuditRecommendationRow,
  AuditReportRow,
  ClientRecord,
  ConversationRow,
  FollowupItemRow,
  SafeInstanceRecord,
} from '../lib/types'
import { DonutChart } from './DonutChart'
import { StackedDailyBarChart } from './StackedDailyBarChart'

type NavTab = 'audits' | 'followup' | 'briefing' | 'whatsapp'

type Props = {
  client: ClientRecord
  userId: string
  onExportPdf: (suggestedName: string) => Promise<void>
  onNavigateTab?: (tab: NavTab) => void
}

type LifecycleCategory = 'novo_meta_ads' | 'novo_organico' | 'retomado' | 'em_followup'
type TableFilter = 'todos' | 'instagram_ads' | 'facebook_ads' | 'organico' | 'em_followup' | 'retomado' | 'aguardando'

type LightMessageRow = {
  conversation_id: string
  from_me: boolean
  occurred_at: string
}

const PAGE_SIZE = 10

function classifyLeadLifecycle(
  conv: ConversationRow,
  sinceMs: number,
  followupConvIds: Set<string>,
  reengagedConvIds: Set<string>,
): LifecycleCategory {
  const firstInMs = conv.first_inbound_at ? Date.parse(conv.first_inbound_at) : NaN
  const lastInMs = conv.last_inbound_at ? Date.parse(conv.last_inbound_at) : NaN

  if (Number.isFinite(firstInMs) && firstInMs >= sinceMs) {
    return conv.lead_source === 'meta_ads' ? 'novo_meta_ads' : 'novo_organico'
  }
  if (reengagedConvIds.has(conv.id) || (Number.isFinite(lastInMs) && lastInMs >= sinceMs)) {
    return 'retomado'
  }
  if (followupConvIds.has(conv.id)) {
    return 'em_followup'
  }
  return 'em_followup'
}

function isAwaitingReply(conv: ConversationRow): boolean {
  if (conv.contact_status === 'nao_contatar' || conv.contact_status === 'encerrado') return false
  const lastIn = conv.last_inbound_at ? Date.parse(conv.last_inbound_at) : NaN
  const lastOut = conv.last_outbound_at ? Date.parse(conv.last_outbound_at) : NaN
  return Number.isFinite(lastIn) && (!Number.isFinite(lastOut) || lastIn > lastOut)
}

function getResponseMinutes(conv: ConversationRow): number | null {
  if (!conv.first_inbound_at || !conv.first_response_at) return null
  const delta = Date.parse(conv.first_response_at) - Date.parse(conv.first_inbound_at)
  return Number.isFinite(delta) && delta >= 0 ? delta / 60_000 : null
}

function didFlowFromMessages(msgs: LightMessageRow[]): boolean {
  let inboundCount = 0
  let seenOutbound = false
  for (const m of msgs) {
    if (m.from_me) seenOutbound = true
    else {
      inboundCount += 1
      if (inboundCount >= 2 || seenOutbound) return true
    }
  }
  return false
}

const CHANNEL_BADGE: Record<AcquisitionChannel, { label: string; className: string }> = {
  instagram_ads: { label: 'Instagram Ads', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  facebook_ads: { label: 'Facebook Ads', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  organico: { label: 'Orgânico', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

const LIFECYCLE_BADGE: Record<LifecycleCategory, { label: string; className: string }> = {
  novo_meta_ads: { label: 'Novo Meta Ads', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  novo_organico: { label: 'Novo Orgânico', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  em_followup: { label: 'Em Follow-up', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  retomado: { label: 'Retomado / Negoc.', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export function DashboardTab({ client, onExportPdf, onNavigateTab }: Props) {
  const [days, setDays] = useState<3 | 7 | 30>(3)
  const [maskPhones, setMaskPhones] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshTick, setRefreshTick] = useState(0)

  const [conversations, setConversations] = useState<ConversationRow[]>([])
  const [messagesByConv, setMessagesByConv] = useState<Map<string, LightMessageRow[]>>(new Map())
  const [followupItems, setFollowupItems] = useState<FollowupItemRow[]>([])
  const [instances, setInstances] = useState<SafeInstanceRecord[]>([])
  const [latestReport, setLatestReport] = useState<AuditReportRow | null>(null)
  const [openRecommendations, setOpenRecommendations] = useState<AuditRecommendationRow[]>([])

  const [tableFilter, setTableFilter] = useState<TableFilter>('todos')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)

  const sinceDate = useMemo(() => computeBrtCivilWindowStart(new Date(), days), [days, refreshTick])
  const sinceMs = sinceDate.getTime()

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const sinceIso = sinceDate.toISOString()

      const [convRes, itemRes, instRes, repRes, recRes] = await Promise.all([
        supabase
          .from('conversations')
          .select(
            'id,contact_name,phone_e164,lead_source,ad_context,is_commercial_lead,temperature,funnel_stage,contact_status,first_inbound_at,first_response_at,last_inbound_at,last_outbound_at,last_message_at',
          )
          .eq('client_id', client.id)
          .gte('last_message_at', sinceIso)
          .order('last_message_at', { ascending: false })
          .limit(300),
        supabase
          .from('followup_items')
          .select(
            'id,batch_id,conversation_id,temperature,context_summary,suggested_message,wa_link,executed,executed_at,reengaged,reengaged_at,recovered_value_cents',
          )
          .eq('client_id', client.id)
          .gte('created_at', new Date(Date.now() - Math.max(days, 14) * 86_400_000).toISOString()),
        supabase
          .from('whatsapp_instances')
          .select('id,client_id,instance_name,connection_status,last_seen_at,created_at')
          .eq('client_id', client.id),
        supabase
          .from('audit_reports')
          .select('id,client_id,period_type,period_start,period_end,metrics,objections,highlights,markdown_content,created_at')
          .eq('client_id', client.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('audit_recommendations')
          .select('id,slug_key,category,title,recommendation,status,times_suggested,evidence_notes,last_checked_at')
          .eq('client_id', client.id)
          .in('status', ['pendente', 'em_observacao'])
          .order('times_suggested', { ascending: false })
          .limit(5),
      ])

      const convList = (convRes.data ?? []) as ConversationRow[]
      const convIds = convList.map(c => c.id)
      const msgMap = new Map<string, LightMessageRow[]>()

      if (convIds.length > 0) {
        const { data: msgRows } = await supabase
          .from('messages')
          .select('conversation_id,from_me,occurred_at')
          .eq('client_id', client.id)
          .in('conversation_id', convIds.slice(0, 200))
          .order('occurred_at', { ascending: true })
          .limit(2000)

        for (const m of (msgRows ?? []) as LightMessageRow[]) {
          const arr = msgMap.get(m.conversation_id) ?? []
          arr.push(m)
          msgMap.set(m.conversation_id, arr)
        }
      }

      if (!active) return
      setConversations(convList)
      setMessagesByConv(msgMap)
      setFollowupItems((itemRes.data ?? []) as FollowupItemRow[])
      setInstances((instRes.data ?? []) as SafeInstanceRecord[])
      setLatestReport((repRes.data as AuditReportRow | null) ?? null)
      setOpenRecommendations((recRes.data ?? []) as AuditRecommendationRow[])
      setLoading(false)
    }
    void load()
    return () => {
      active = false
    }
  }, [client.id, days, sinceDate, refreshTick])

  useEffect(() => {
    setPage(1)
  }, [client.id, days, tableFilter, searchQuery])

  const analytics = useMemo(() => {
    const followupConvIds = new Set(followupItems.map(i => i.conversation_id))
    const reengagedConvIds = new Set(followupItems.filter(i => i.reengaged).map(i => i.conversation_id))

    let newMetaAds = 0
    let newOrganic = 0
    let inFollowup = 0
    let reengaged = 0
    let instagramAdsTotal = 0
    let facebookAdsTotal = 0
    let organicTotal = 0
    let flowedTotal = 0
    let flowedMeta = 0
    let unanswered = 0
    let stale24h = 0
    let onlyOutboundCount = 0

    const channelEng: Record<AcquisitionChannel, { total: number; flowed: number }> = {
      instagram_ads: { total: 0, flowed: 0 },
      facebook_ads: { total: 0, flowed: 0 },
      organico: { total: 0, flowed: 0 },
    }

    const firstRespMinutes: number[] = []
    const nowMs = Date.now()
    const dailyInput: { entryAt: string | null; channel: AcquisitionChannel }[] = []

    const classified = conversations.map(conv => {
      const channel = resolveAcquisitionChannel(conv.lead_source, conv.ad_context)
      const lifecycle = classifyLeadLifecycle(conv, sinceMs, followupConvIds, reengagedConvIds)
      const convMsgs = messagesByConv.get(conv.id) ?? []
      const flowed = didFlowFromMessages(convMsgs)

      if (lifecycle === 'novo_meta_ads') newMetaAds += 1
      else if (lifecycle === 'novo_organico') newOrganic += 1
      else if (lifecycle === 'retomado') reengaged += 1
      else inFollowup += 1

      if (channel === 'instagram_ads') instagramAdsTotal += 1
      else if (channel === 'facebook_ads') facebookAdsTotal += 1
      else organicTotal += 1

      channelEng[channel].total += 1
      if (flowed) {
        flowedTotal += 1
        channelEng[channel].flowed += 1
        if (channel !== 'organico') flowedMeta += 1
      }

      if (!conv.first_inbound_at && conv.last_outbound_at) {
        onlyOutboundCount += 1
      }

      dailyInput.push({
        entryAt: conv.first_inbound_at ?? conv.last_message_at,
        channel,
      })

      const respMin = getResponseMinutes(conv)
      if (respMin !== null) firstRespMinutes.push(respMin)

      const awaiting = isAwaitingReply(conv)
      if (awaiting) {
        unanswered += 1
        const lastIn = conv.last_inbound_at ? Date.parse(conv.last_inbound_at) : NaN
        if (Number.isFinite(lastIn) && nowMs - lastIn >= 24 * 3_600_000) stale24h += 1
      }

      return { conv, channel, lifecycle, flowed, awaiting, respMin }
    })

    const total = conversations.length
    const metaAdsTotal = instagramAdsTotal + facebookAdsTotal
    const metaSharePct = total > 0 ? Math.round((metaAdsTotal / total) * 1000) / 10 : 0
    const flowedPct = total > 0 ? Math.round((flowedTotal / total) * 1000) / 10 : 0
    const totalFollowupCycle = inFollowup + reengaged
    const upToDate = Math.max(0, total - unanswered)
    const avgResp =
      firstRespMinutes.length > 0
        ? firstRespMinutes.reduce((a, b) => a + b, 0) / firstRespMinutes.length
        : null

    const totalFollowups = followupItems.length
    const executedFollowups = followupItems.filter(i => i.executed).length
    const executionRate = totalFollowups > 0 ? Math.round((executedFollowups / totalFollowups) * 100) : 0
    const recoveredCents = followupItems.reduce((acc, i) => acc + (i.recovered_value_cents ?? 0), 0)

    const dailyEntries = buildDailyEntriesBrt(dailyInput, sinceDate, new Date())
    const channelRows = (
      [
        { id: 'instagram_ads', label: 'Instagram Ads', ...channelEng.instagram_ads },
        { id: 'facebook_ads', label: 'Facebook Ads', ...channelEng.facebook_ads },
        { id: 'organico', label: 'Entrada Direta / Orgânico', ...channelEng.organico },
      ] as const
    ).map(ch => ({
      ...ch,
      ratePct: ch.total > 0 ? Math.round((ch.flowed / ch.total) * 100) : 0,
    }))

    return {
      total,
      metaAdsTotal,
      instagramAdsTotal,
      facebookAdsTotal,
      organicTotal,
      metaSharePct,
      flowedTotal,
      flowedMeta,
      flowedPct,
      newMetaAds,
      newOrganic,
      inFollowup,
      reengaged,
      totalFollowupCycle,
      upToDate,
      unanswered,
      stale24h,
      onlyOutboundCount,
      avgResp,
      measuredResponseCount: firstRespMinutes.length,
      totalFollowups,
      executedFollowups,
      executionRate,
      recoveredCents,
      dailyEntries,
      channelRows,
      classified,
    }
  }, [conversations, messagesByConv, followupItems, sinceMs, sinceDate])

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return analytics.classified.filter(row => {
      if (tableFilter === 'aguardando' && !row.awaiting) return false
      else if (
        (tableFilter === 'instagram_ads' || tableFilter === 'facebook_ads' || tableFilter === 'organico') &&
        row.channel !== tableFilter
      ) {
        return false
      } else if (
        (tableFilter === 'em_followup' || tableFilter === 'retomado') &&
        row.lifecycle !== tableFilter
      ) {
        return false
      }

      if (!q) return true
      const name = (row.conv.contact_name ?? '').toLowerCase()
      const phone = (row.conv.phone_e164 ?? '').toLowerCase()
      return name.includes(q) || phone.includes(q)
    })
  }, [analytics.classified, tableFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * PAGE_SIZE
  const paginatedRows = filteredRows.slice(pageStart, pageStart + PAGE_SIZE)

  const maxChannelTotal = Math.max(1, ...analytics.channelRows.map(c => c.total))

  return (
    <div className="space-y-6">
      {/* Cabeçalho e controles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Panorama Comercial do WhatsApp</h2>
          <p className="text-sm text-slate-500">
            Aquisição Instagram vs. Facebook, fluxo real de diálogo, follow-up e recuperação — {client.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {([3, 7, 30] as const).map(d => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  days === d ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {d === 3 ? '3 dias (Auditoria)' : `${d} dias`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setRefreshTick(t => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>

          <button
            type="button"
            onClick={() => setMaskPhones(v => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {maskPhones ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {maskPhones ? 'Mostrar telefones' : 'Mascarar (LGPD)'}
          </button>

          <button
            type="button"
            onClick={() => void onExportPdf(`dashboard-${client.slug}-${days}d.pdf`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar PDF
          </button>
        </div>
      </div>

      {/* Status das instâncias */}
      <div className="flex flex-wrap items-center gap-2">
        {instances.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs text-amber-800">
            <WifiOff className="w-3.5 h-3.5" /> Nenhuma instância WhatsApp vinculada ainda
          </span>
        ) : (
          instances.map(inst => {
            const isOpen = inst.connection_status === 'open'
            return (
              <span
                key={inst.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  isOpen
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {isOpen ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                Instância {inst.instance_name}: {isOpen ? 'Conectada' : inst.connection_status}
              </span>
            )
          })
        )}
        <span className="text-xs text-slate-400 tabular-nums">
          · Janela desde {formatDateTimeBr(sinceDate.toISOString())} (BRT)
        </span>
      </div>

      {/* Linha 1: 5 Cards Executivos */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map(n => (
            <div key={n} className="h-28 rounded-xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>TOTAL DE CONTATOS</span>
              <Users className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">{analytics.total}</div>
            <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
              {analytics.metaAdsTotal} Meta Ads + {analytics.organicTotal} Orgânico
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>ENTRADAS META ADS</span>
              <Megaphone className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">{analytics.metaAdsTotal}</div>
            <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
              {analytics.instagramAdsTotal} Instagram · {analytics.facebookAdsTotal} Facebook ({analytics.metaSharePct}%)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>FLUIU CONVERSA</span>
              <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">{analytics.flowedTotal}</div>
            <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
              {analytics.flowedPct}% do total ({analytics.flowedMeta}/{analytics.metaAdsTotal} Meta)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>FOLLOW-UP / NEGOC.</span>
              <Repeat className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {analytics.totalFollowupCycle}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
              {analytics.inFollowup} em rodada · {analytics.reengaged} retomados
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>1ª RESPOSTA & EXEC.</span>
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMinutesHuman(analytics.avgResp)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
              Exec.: {analytics.executionRate}% · {formatCurrencyBrl(analytics.recoveredCents)}
            </div>
          </div>
        </div>
      )}

      {/* Linha 2: Gráfico de Entradas Diárias Empilhadas */}
      <StackedDailyBarChart
        title="Entradas Diárias no WhatsApp"
        subtitle="Distribuição dia a dia entre Instagram Ads, Facebook Ads e Orgânico"
        data={analytics.dailyEntries}
      />

      {/* Linha 3: Engajamento por Canal + Panorama Comercial / Pulso */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Engajamento por Canal (Fluiu / Total)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Compara quantos contatos realmente dialogaram após a 1ª mensagem
              </p>
            </div>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>

          <div className="space-y-3.5 pt-1">
            {analytics.channelRows.map(ch => {
              const totalBarPct = Math.max(6, Math.round((ch.total / maxChannelTotal) * 100))
              const flowedPct = ch.total > 0 ? Math.round((ch.flowed / ch.total) * 100) : 0
              return (
                <div key={ch.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{ch.label}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {ch.flowed}/{ch.total} ({ch.ratePct}%)
                    </span>
                  </div>
                  <div className="h-4 w-full rounded-md bg-slate-50 overflow-hidden">
                    <div
                      className="h-full rounded-md bg-slate-200 overflow-hidden"
                      style={{ width: `${totalBarPct}%` }}
                    >
                      <div
                        className="h-full rounded-md bg-blue-700 bar-fill"
                        style={{ transform: `scaleX(${flowedPct / 100})` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200" /> Total recebido
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" /> Fluiu conversa
              </span>
            </div>
            <span className="tabular-nums">
              Em dia: <strong className="text-slate-700">{analytics.upToDate}</strong> · Aguardando:{' '}
              <strong className={analytics.unanswered > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {analytics.unanswered}
              </strong>
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <DonutChart
            title="Panorama Comercial do WhatsApp"
            subtitle="Novos leads vs contatos renovados em follow-up e negociação"
            centerLabel="Conversas"
            segments={[
              { id: 'new_meta', label: 'Novos pelo Meta Ads', value: analytics.newMetaAds, color: '#1d4ed8' },
              { id: 'new_org', label: 'Novos Orgânicos', value: analytics.newOrganic, color: '#0f172a' },
              { id: 'fu', label: 'Em Rodada de Follow-up', value: analytics.inFollowup, color: '#d97706' },
              { id: 'ret', label: 'Retomados / Negociação', value: analytics.reengaged, color: '#10b981' },
            ]}
          />

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">Pulso da Auditoria & Alertas</span>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('audits')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer no-print"
                >
                  Abrir Relatório Completo <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {latestReport ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <FileBarChart2 className="w-4 h-4 text-slate-600 shrink-0" />
                  Último boletim ({latestReport.period_type}) gerado em {formatDateTimeBr(latestReport.created_at)}
                </span>
              </div>
            ) : (
              <div className="rounded-lg bg-blue-50/70 border border-blue-200 px-3 py-2 flex items-center gap-2 text-xs text-blue-900">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                Auditorias agendadas para Quarta e Sábado às 23:00 BRT.
              </div>
            )}

            {analytics.onlyOutboundCount > 0 && (
              <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  {analytics.onlyOutboundCount} contato(s) somente saída (revise se é alerta interno na Blacklist).
                </span>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('briefing')}
                    className="shrink-0 rounded bg-white border border-amber-300 px-2 py-0.5 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer no-print"
                  >
                    Blacklist
                  </button>
                )}
              </div>
            )}

            {openRecommendations.length > 0 && (
              <div className="text-xs text-slate-600">
                <strong>{openRecommendations.length}</strong> melhoria(s) em acompanhamento:{' '}
                <span className="text-slate-800">{openRecommendations[0]?.title}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Linha 4 (Final da página): Contatos com Interação — Paginação de 10 em 10 */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden print-clean">
        <div className="px-5 py-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">
                Contatos com interação nos últimos {days} dias ({filteredRows.length})
              </h3>
            </div>

            <div className="relative no-print">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar nome ou telefone..."
                className="w-56 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 no-print">
            {(
              [
                { id: 'todos', label: `Todos (${analytics.total})` },
                { id: 'instagram_ads', label: `Instagram Ads (${analytics.instagramAdsTotal})` },
                { id: 'facebook_ads', label: `Facebook Ads (${analytics.facebookAdsTotal})` },
                { id: 'organico', label: `Orgânico (${analytics.organicTotal})` },
                { id: 'em_followup', label: `Em Follow-up (${analytics.inFollowup})` },
                { id: 'retomado', label: `Retomados (${analytics.reengaged})` },
                { id: 'aguardando', label: `Aguardando (${analytics.unanswered})` },
              ] as { id: TableFilter; label: string }[]
            ).map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTableFilter(pill.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                  tableFilter === pill.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Canal</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 font-medium">Diálogo</th>
                <th className="px-4 py-3 font-medium">1ª Resposta</th>
                <th className="px-4 py-3 font-medium">Última Interação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3, 4, 5].map(n => (
                  <tr key={n}>
                    <td colSpan={6} className="px-4 py-3">
                      <div className="h-5 rounded bg-slate-100 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Nenhum contato encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ conv, channel, lifecycle, flowed, awaiting, respMin }) => {
                  const chBadge = CHANNEL_BADGE[channel]
                  const lcBadge = LIFECYCLE_BADGE[lifecycle]
                  return (
                    <tr key={conv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          <span>{conv.contact_name || 'Sem nome'}</span>
                          {awaiting && (
                            <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-semibold">
                              Aguardando
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 tabular-nums">{maskPhoneLgpd(conv.phone_e164, maskPhones)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 font-medium ${chBadge.className}`}>
                          {chBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 font-medium ${lcBadge.className}`}>
                          {lcBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-medium ${
                            flowed ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {flowed ? 'Fluiu' : 'Só 1ª msg'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 tabular-nums">{formatMinutesHuman(respMin)}</td>
                      <td className="px-4 py-3 text-slate-500 tabular-nums">{formatDateTimeBr(conv.last_message_at)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé de paginação de 10 em 10 */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 no-print tabular-nums">
          <div>
            {filteredRows.length === 0
              ? '0 registros'
              : `Mostrando ${pageStart + 1}–${Math.min(pageStart + PAGE_SIZE, filteredRows.length)} de ${filteredRows.length} contatos (10 por página)`}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="font-medium text-slate-700">
              Página {safePage} de {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Próxima <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
