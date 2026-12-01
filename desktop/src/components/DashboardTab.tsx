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
  Flame,
  Megaphone,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  computeBrtCivilWindowStart,
  formatCurrencyBrl,
  formatDateTimeBr,
  formatMinutesHuman,
  maskPhoneLgpd,
} from '../lib/format'
import type {
  AuditRecommendationRow,
  AuditReportRow,
  ClientRecord,
  ConversationRow,
  FollowupItemRow,
  SafeInstanceRecord,
} from '../lib/types'
import { DonutChart } from './DonutChart'

type NavTab = 'audits' | 'followup' | 'briefing' | 'whatsapp'

type Props = {
  client: ClientRecord
  userId: string
  onExportPdf: (suggestedName: string) => Promise<void>
  onNavigateTab?: (tab: NavTab) => void
}

type LifecycleCategory = 'novo_meta_ads' | 'novo_organico' | 'retomado' | 'em_followup'
type TableFilter = 'todos' | LifecycleCategory | 'aguardando'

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
  const [followupItems, setFollowupItems] = useState<FollowupItemRow[]>([])
  const [instances, setInstances] = useState<SafeInstanceRecord[]>([])
  const [latestReport, setLatestReport] = useState<AuditReportRow | null>(null)
  const [openRecommendations, setOpenRecommendations] = useState<AuditRecommendationRow[]>([])

  // Controles da tabela paginada no fim da página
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
            'id,contact_name,phone_e164,lead_source,is_commercial_lead,temperature,funnel_stage,contact_status,first_inbound_at,first_response_at,last_inbound_at,last_outbound_at,last_message_at',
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

      if (!active) return
      setConversations((convRes.data ?? []) as ConversationRow[])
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

  // Reset paginação quando mudam os filtros ou cliente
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
    let metaAdsTotal = 0
    let organicTotal = 0
    let unanswered = 0
    let stale24h = 0
    let onlyOutboundCount = 0

    const firstRespMinutes: number[] = []
    const slaBuckets = { fast5: 0, ok15: 0, slow60: 0, over1h: 0 }
    const tempCounts = { quente: 0, morno: 0, frio: 0, pendente: 0 }

    const nowMs = Date.now()
    const classified = conversations.map(conv => {
      const lifecycle = classifyLeadLifecycle(conv, sinceMs, followupConvIds, reengagedConvIds)
      if (lifecycle === 'novo_meta_ads') newMetaAds += 1
      else if (lifecycle === 'novo_organico') newOrganic += 1
      else if (lifecycle === 'retomado') reengaged += 1
      else inFollowup += 1

      if (conv.lead_source === 'meta_ads') metaAdsTotal += 1
      else organicTotal += 1

      if (!conv.first_inbound_at && conv.last_outbound_at) {
        onlyOutboundCount += 1
      }

      const respMin = getResponseMinutes(conv)
      if (respMin !== null) {
        firstRespMinutes.push(respMin)
        if (respMin <= 5) slaBuckets.fast5 += 1
        else if (respMin <= 15) slaBuckets.ok15 += 1
        else if (respMin <= 60) slaBuckets.slow60 += 1
        else slaBuckets.over1h += 1
      }

      const awaiting = isAwaitingReply(conv)
      if (awaiting) {
        unanswered += 1
        const lastIn = conv.last_inbound_at ? Date.parse(conv.last_inbound_at) : NaN
        if (Number.isFinite(lastIn) && nowMs - lastIn >= 24 * 3_600_000) stale24h += 1
      }

      if (conv.temperature === 'quente') tempCounts.quente += 1
      else if (conv.temperature === 'morno') tempCounts.morno += 1
      else if (conv.temperature === 'frio') tempCounts.frio += 1
      else tempCounts.pendente += 1

      return { conv, lifecycle, awaiting, respMin }
    })

    const total = conversations.length
    const totalNew = newMetaAds + newOrganic
    const totalFollowupCycle = inFollowup + reengaged
    const upToDate = Math.max(0, total - unanswered)
    const avgResp =
      firstRespMinutes.length > 0
        ? firstRespMinutes.reduce((a, b) => a + b, 0) / firstRespMinutes.length
        : null

    const totalFollowups = followupItems.length
    const executedFollowups = followupItems.filter(i => i.executed).length
    const reengagedFollowups = followupItems.filter(i => i.reengaged).length
    const executionRate = totalFollowups > 0 ? Math.round((executedFollowups / totalFollowups) * 100) : 0
    const reengagementRate =
      executedFollowups > 0 ? Math.round((reengagedFollowups / executedFollowups) * 100) : 0
    const recoveredCents = followupItems.reduce((acc, i) => acc + (i.recovered_value_cents ?? 0), 0)

    return {
      total,
      totalNew,
      newMetaAds,
      newOrganic,
      inFollowup,
      reengaged,
      totalFollowupCycle,
      metaAdsTotal,
      organicTotal,
      upToDate,
      unanswered,
      stale24h,
      onlyOutboundCount,
      avgResp,
      measuredResponseCount: firstRespMinutes.length,
      slaBuckets,
      tempCounts,
      totalFollowups,
      executedFollowups,
      executionRate,
      reengagementRate,
      recoveredCents,
      classified,
    }
  }, [conversations, followupItems, sinceMs])

  // Filtro e paginação estrita de 10 em 10 na base do dashboard
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return analytics.classified.filter(row => {
      if (tableFilter === 'aguardando') {
        if (!row.awaiting) return false
      } else if (tableFilter !== 'todos' && row.lifecycle !== tableFilter) {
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

  const slaTotal = analytics.measuredResponseCount || 1
  const slaRows = [
    { label: 'Até 5 min (Excelente)', count: analytics.slaBuckets.fast5, color: 'bg-emerald-500' },
    { label: '5 a 15 min (No alvo)', count: analytics.slaBuckets.ok15, color: 'bg-blue-500' },
    { label: '15 a 60 min (Atenção)', count: analytics.slaBuckets.slow60, color: 'bg-amber-500' },
    { label: 'Acima de 1h (Crítico)', count: analytics.slaBuckets.over1h, color: 'bg-rose-500' },
  ]

  return (
    <div className="space-y-6">
      {/* Cabeçalho e controles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Panorama Comercial do WhatsApp</h2>
          <p className="text-sm text-slate-500">
            Visão executiva de captação, tempo de resposta, follow-up e recuperação — {client.name}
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
            title="Atualizar dados do Supabase"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>

          <button
            type="button"
            onClick={() => setMaskPhones(v => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Ocultar números de telefone para compartilhamento LGPD"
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

      {/* Status das instâncias WhatsApp */}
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
        <span className="text-xs text-slate-400">
          · Janela desde {formatDateTimeBr(sinceDate.toISOString())} (BRT)
        </span>
      </div>

      {/* Linha 1: 4 Cards Executivos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 card-enter" style={{ animationDelay: '0ms' }}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Novos Leads ({days}d)</span>
            <Megaphone className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : analytics.totalNew}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="text-blue-700 font-semibold">{analytics.newMetaAds} Meta Ads</span>
            <span>·</span>
            <span>{analytics.newOrganic} Orgânico</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 card-enter" style={{ animationDelay: '45ms' }}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Em Follow-up / Negociação</span>
            <Repeat className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : analytics.totalFollowupCycle}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="text-amber-700 font-medium">{analytics.inFollowup} em rodada</span>
            <span>·</span>
            <span className="text-emerald-700 font-medium">{analytics.reengaged} retomados</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 card-enter" style={{ animationDelay: '90ms' }}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>1ª Resposta & Fila</span>
            <Clock className="w-4 h-4 text-slate-500" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : formatMinutesHuman(analytics.avgResp)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Em dia: <strong className="text-slate-700">{analytics.upToDate}</strong> · Aguardando:{' '}
            <strong className={analytics.unanswered > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {analytics.unanswered}
            </strong>
            {analytics.stale24h > 0 && (
              <span className="text-rose-600 font-medium"> ({analytics.stale24h} &gt;24h)</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 card-enter" style={{ animationDelay: '135ms' }}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Execução & Receita</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {loading ? '—' : `${analytics.executionRate}%`}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {analytics.executedFollowups}/{analytics.totalFollowups} abordados ·{' '}
            <strong className="text-emerald-700">{formatCurrencyBrl(analytics.recoveredCents)}</strong>
          </div>
        </div>
      </div>

      {/* Linha 2: 2 Gráficos de Rosca Interativos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutChart
          title="Origem dos Contatos no Período"
          subtitle="Total de conversas com interação distribuídas por fonte de aquisição"
          centerLabel="Contatos"
          segments={[
            { id: 'meta', label: 'Meta Ads (Anúncios)', value: analytics.metaAdsTotal, color: '#2563eb' },
            { id: 'org', label: 'Orgânico / Outras Fontes', value: analytics.organicTotal, color: '#64748b' },
          ]}
        />

        <DonutChart
          title="Panorama Comercial do WhatsApp"
          subtitle="Separação entre novos leads e contatos renovados em follow-up/negociação"
          centerLabel="Conversas"
          segments={[
            { id: 'new_meta', label: 'Novos pelo Meta Ads', value: analytics.newMetaAds, color: '#2563eb' },
            { id: 'new_org', label: 'Novos Orgânicos', value: analytics.newOrganic, color: '#0f172a' },
            { id: 'fu', label: 'Em Rodada de Follow-up', value: analytics.inFollowup, color: '#d97706' },
            { id: 'ret', label: 'Retomados / Negociação', value: analytics.reengaged, color: '#10b981' },
          ]}
        />
      </div>

      {/* Linha 3: Inteligência Comercial (SLA + Temperatura | Pulso da Auditoria & Alertas) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 card-enter">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Velocidade de Atendimento (1ª Resposta)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Medida em {analytics.measuredResponseCount} conversa(s) com entrada do lead
            </p>
          </div>

          <div className="space-y-3">
            {slaRows.map(row => {
              const ratio = analytics.measuredResponseCount > 0 ? row.count / slaTotal : 0
              const pct = analytics.measuredResponseCount > 0 ? Math.round(ratio * 100) : 0
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">{row.label}</span>
                    <span className="text-slate-900 font-semibold tabular-nums">
                      {row.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.color} bar-fill`}
                      style={{ transform: `scaleX(${ratio})` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-600 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-rose-500" /> Termômetro comercial:
            </span>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-rose-50 text-rose-700 px-2.5 py-0.5 font-medium">
                {analytics.tempCounts.quente} Quentes
              </span>
              <span className="rounded-full bg-amber-50 text-amber-800 px-2.5 py-0.5 font-medium">
                {analytics.tempCounts.morno} Mornos
              </span>
              <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 font-medium">
                {analytics.tempCounts.frio} Frios
              </span>
              <span className="rounded-full bg-slate-50 border border-slate-200 text-slate-500 px-2.5 py-0.5">
                {analytics.tempCounts.pendente} Pendentes
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4 card-enter">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Pulso da Auditoria & Alertas</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ciclos fixos: Quarta (Seg–Qua) e Sábado (Qui–Sáb) às 23:00 BRT
                </p>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('audits')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer no-print"
                >
                  Ver Boletim <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {latestReport ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <FileBarChart2 className="w-4 h-4 text-slate-700 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Último boletim ({latestReport.period_type}) publicado
                    </div>
                    <div className="text-slate-500">Em {formatDateTimeBr(latestReport.created_at)}</div>
                  </div>
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('audits')}
                    className="rounded-md bg-white border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer no-print"
                  >
                    Abrir
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-3 flex items-start gap-2.5 text-xs text-blue-900">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Aguardando 1ª auditoria automática:</strong> os leads já estão sendo captados. Preencha o{' '}
                  <strong>Briefing Comercial</strong> para calibrar a análise de Quarta/Sábado às 23h.
                </div>
              </div>
            )}

            {analytics.onlyOutboundCount > 0 && (
              <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-3 flex items-start justify-between gap-3 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>{analytics.onlyOutboundCount} conversa(s) somente com saída</strong> (sem mensagem de entrada
                    do contato — podem ser alertas internos ou follow-ups antigos). Revise na Blacklist se houver número interno.
                  </div>
                </div>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('briefing')}
                    className="shrink-0 rounded-md bg-white border border-amber-300 px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 cursor-pointer no-print"
                  >
                    Blacklist
                  </button>
                )}
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Melhorias em aberto ({openRecommendations.length})
              </div>
              {openRecommendations.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhuma pendência aberta de melhoria no momento.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {openRecommendations.slice(0, 3).map(rec => (
                    <li
                      key={rec.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-800 truncate">{rec.title}</span>
                      <span className="shrink-0 rounded bg-amber-100 text-amber-800 px-2 py-0.5 text-[11px] font-medium">
                        {rec.times_suggested}x
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {onNavigateTab && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => onNavigateTab('followup')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Abrir Fila de Follow-up
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('briefing')}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Editar Briefing & Blacklist
              </button>
            </div>
          )}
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
                { id: 'novo_meta_ads', label: `Novos Meta Ads (${analytics.newMetaAds})` },
                { id: 'novo_organico', label: `Novos Orgânico (${analytics.newOrganic})` },
                { id: 'em_followup', label: `Em Follow-up (${analytics.inFollowup})` },
                { id: 'retomado', label: `Retomados (${analytics.reengaged})` },
                { id: 'aguardando', label: `Aguardando (${analytics.unanswered})` },
              ] as { id: TableFilter; label: string }[]
            ).map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTableFilter(pill.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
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
                <th className="px-4 py-3 font-medium">Origem</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 font-medium">1ª Resposta</th>
                <th className="px-4 py-3 font-medium">Temperatura</th>
                <th className="px-4 py-3 font-medium">Última Interação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Carregando dados do Supabase...
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Nenhum contato encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ conv, lifecycle, awaiting, respMin }) => {
                  const badge = LIFECYCLE_BADGE[lifecycle]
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
                        <div className="text-slate-500">{maskPhoneLgpd(conv.phone_e164, maskPhones)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-medium ${
                            conv.lead_source === 'meta_ads'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {conv.lead_source === 'meta_ads' ? 'Meta Ads' : 'Orgânico'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 tabular-nums">
                        {formatMinutesHuman(respMin)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-medium capitalize ${
                            conv.temperature === 'quente'
                              ? 'bg-rose-50 text-rose-700'
                              : conv.temperature === 'morno'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {conv.temperature ?? 'pendente'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTimeBr(conv.last_message_at)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé de paginação de 10 em 10 */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 no-print">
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
