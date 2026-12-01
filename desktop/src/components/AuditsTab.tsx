import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Download, Eye, EyeOff, FileText, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatDateTimeBr, maskPhonesInText } from '../lib/format'
import type {
  AuditRecommendationRow,
  AuditReportRow,
  ClientRecord,
  ExecutiveReportData,
} from '../lib/types'
import { ExecutiveReportView } from './ExecutiveReportView'

type Props = {
  client: ClientRecord
  userId: string
  onExportPdf: (suggestedName: string) => Promise<void>
}

const STATUS_BADGES: Record<string, string> = {
  pendente: 'bg-amber-50 text-amber-800 border-amber-200',
  em_observacao: 'bg-blue-50 text-blue-800 border-blue-200',
  aplicada: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  resolvida: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ignorada: 'bg-rose-50 text-rose-800 border-rose-200',
}

function isExecutiveReportData(val: unknown): val is ExecutiveReportData {
  if (!val || typeof val !== 'object') return false
  const obj = val as Record<string, unknown>
  return Boolean(obj.kpis && Array.isArray(obj.dailyEntries) && Array.isArray(obj.leadDetails))
}

export function AuditsTab({ client, userId, onExportPdf }: Props) {
  const [reports, setReports] = useState<AuditReportRow[]>([])
  const [recommendations, setRecommendations] = useState<AuditRecommendationRow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [maskPhones, setMaskPhones] = useState(true)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const [repRes, recRes] = await Promise.all([
        supabase
          .from('audit_reports')
          .select('id,client_id,period_type,period_start,period_end,metrics,objections,highlights,markdown_content,created_at')
          .eq('client_id', client.id)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('audit_recommendations')
          .select('id,slug_key,category,title,recommendation,status,times_suggested,evidence_notes,last_checked_at')
          .eq('client_id', client.id)
          .order('updated_at', { ascending: false })
          .limit(30),
      ])

      if (!active) return
      const repList = (repRes.data ?? []) as AuditReportRow[]
      setReports(repList)
      setSelectedId(repList[0]?.id ?? null)
      setRecommendations((recRes.data ?? []) as AuditRecommendationRow[])
      setLoading(false)
    }
    void load()
    return () => {
      active = false
    }
  }, [client.id])

  const selected = reports.find(r => r.id === selectedId) ?? reports[0] ?? null
  const executiveData = selected
    ? isExecutiveReportData(selected.highlights?.executiveReport)
      ? selected.highlights.executiveReport
      : null
    : null

  async function handlePdf() {
    const filename = selected
      ? `relatorio-${client.slug}-${selected.period_type}-${selected.created_at.slice(0, 10)}.pdf`
      : `auditorias-${client.slug}.pdf`
    await onExportPdf(filename)
    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'pdf_exported',
      metadata: { report_id: selected?.id ?? null, masked_phones: maskPhones },
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Auditorias & Relatório Executivo PDF</h2>
          <p className="text-sm text-slate-500">
            Ciclos de Quarta (Seg–Qua) e Sábado (Qui–Sáb) com funil, motivos de perda e memória anti-repetição.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMaskPhones(v => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {maskPhones ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {maskPhones ? 'Telefones mascarados (LGPD)' : 'Mostrar telefones'}
          </button>

          <button
            type="button"
            onClick={() => void handlePdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar PDF do Relatório
          </button>
        </div>
      </div>

      {/* Seletor de relatórios */}
      {reports.length > 0 && (
        <div className="flex flex-wrap gap-2 no-print">
          {reports.map(r => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer tabular-nums ${
                selected?.id === r.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {r.period_type.toUpperCase()} · {formatDateTimeBr(r.created_at).slice(0, 10)}
            </button>
          ))}
        </div>
      )}

      {/* Relatório Executivo ou Fallback Markdown */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map(n => (
              <div key={n} className="h-24 rounded-xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
          <div className="h-56 rounded-xl bg-slate-200/70 animate-pulse" />
        </div>
      ) : !selected ? (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-slate-500">
          <FileText className="w-8 h-8 mx-auto mb-2 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">Nenhum boletim publicado ainda para {client.name}.</p>
          <p className="text-xs mt-1">
            As auditorias rodam automaticamente às Quartas e Sábados às 23:00 BRT.
          </p>
        </div>
      ) : executiveData ? (
        <ExecutiveReportView
          clientName={client.name}
          periodStart={selected.period_start}
          periodEnd={selected.period_end}
          createdAt={selected.created_at}
          data={executiveData}
          maskPhones={maskPhones}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6 print-clean space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                Boletim {selected.period_type}
              </span>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">{client.name}</h3>
            </div>
            <div className="text-xs text-slate-500 text-right tabular-nums">
              <div>
                Período: {formatDateTimeBr(selected.period_start)} até {formatDateTimeBr(selected.period_end)}
              </div>
              <div>Gerado em: {formatDateTimeBr(selected.created_at)}</div>
            </div>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
            {maskPhonesInText(selected.markdown_content, maskPhones)}
          </pre>
        </div>
      )}

      {/* Memória Anti-Repetição (Recomendações) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 print-clean no-print">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Acompanhamento de Melhorias & Scripts (Anti-Repetição)
            </h3>
            <p className="text-xs text-slate-500">
              O sistema verifica a cada ciclo se as sugestões anteriores foram aplicadas antes de propor novas.
            </p>
          </div>
        </div>

        {recommendations.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhuma recomendação registrada ainda.</p>
        ) : (
          <div className="space-y-3">
            {recommendations.map(rec => (
              <div key={rec.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {rec.status === 'aplicada' || rec.status === 'resolvida' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : rec.status === 'ignorada' ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-600" />
                    )}
                    <span className="text-sm font-semibold text-slate-900">{rec.title}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 uppercase">
                      {rec.category}
                    </span>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize tabular-nums ${
                      STATUS_BADGES[rec.status] ?? 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {rec.status.replace('_', ' ')} · {rec.times_suggested}x
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-700 leading-relaxed">{rec.recommendation}</p>
                {rec.evidence_notes && (
                  <p className="mt-2 text-xs text-slate-500 italic">Evidência: {rec.evidence_notes}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
