import { formatDateTimeBr, maskPhonesInText } from '../lib/format'
import type { AcquisitionChannel, ExecutiveReportData } from '../lib/types'
import { StackedDailyBarChart } from './StackedDailyBarChart'

type Props = {
  clientName: string
  periodStart: string
  periodEnd: string
  createdAt: string
  data: ExecutiveReportData
  maskPhones: boolean
}

const ORIGIN_PILL: Record<AcquisitionChannel, { label: string; className: string }> = {
  instagram_ads: { label: 'Instagram Ads', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  facebook_ads: { label: 'Facebook Ads', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  organico: { label: 'Orgânico / Direto', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

function getFunnelStageBadgeClass(stage: string): string {
  const normalized = stage.trim()
  if (normalized.startsWith('4.')) return 'bg-emerald-50 text-emerald-800 border-emerald-200'
  if (normalized.startsWith('3.')) return 'bg-amber-50 text-amber-800 border-amber-200'
  if (normalized.startsWith('2.')) return 'bg-sky-50 text-sky-700 border-sky-200'
  if (normalized.startsWith('1.')) return 'bg-slate-100 text-slate-600 border-slate-200'
  return 'bg-slate-100 text-slate-800 border-slate-200'
}

export function ExecutiveReportView({
  clientName,
  periodStart,
  periodEnd,
  createdAt,
  data,
  maskPhones,
}: Props) {
  const maxFunnel = Math.max(1, ...data.funnel.map(f => f.count))
  const maxOutcome = Math.max(1, ...data.outcomes.map(o => o.count))

  const kpiCards = [
    {
      label: 'TOTAL DE CONTATOS',
      value: data.kpis.totalContacts,
      detail: data.kpis.totalContactsDetail,
      dotColor: 'bg-slate-900',
    },
    {
      label: 'ENTRADAS META ADS',
      value: data.kpis.metaAdsCount,
      detail: data.kpis.metaAdsDetail,
      dotColor: 'bg-blue-700',
    },
    {
      label: 'FLUIU CONVERSA',
      value: data.kpis.flowedCount,
      detail: data.kpis.flowedDetail,
      dotColor: 'bg-sky-500',
    },
    {
      label: data.kpis.qualifiedIntentLabel?.trim() || 'INTENÇÃO REAL',
      value: data.kpis.qualifiedIntentCount ?? data.kpis.showedInterestCount ?? 0,
      detail: data.kpis.qualifiedIntentDetail ?? data.kpis.showedInterestDetail ?? '',
      dotColor: 'bg-amber-500',
    },
    {
      label: 'AGENDOU / CONVERTEU',
      value: data.kpis.convertedCount,
      detail: data.kpis.convertedDetail,
      dotColor: 'bg-emerald-500',
    },
  ]

  return (
    <div className="space-y-6">
      {/* PÁGINA 1: Cabeçalho Azul-Marinho + 5 KPIs + Entradas Diárias + Funil & Engajamento */}
      <section className="space-y-5">
        <div className="rounded-xl bg-[#123867] text-white px-6 py-5 flex flex-wrap items-start justify-between gap-4 print-avoid-break">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Relatório de Leads Meta & WhatsApp Comercial
            </h2>
            <p className="text-xs text-blue-100 mt-1">
              {clientName} · {data.subtitle}
            </p>
          </div>
          <div className="text-xs text-blue-100 text-right space-y-0.5 tabular-nums">
            <div>
              Número analisado: <strong className="text-white">{data.analyzedChannelLabel}</strong>
            </div>
            <div>
              Período:{' '}
              <strong className="text-white">
                {formatDateTimeBr(periodStart).slice(0, 10)} a {formatDateTimeBr(periodEnd).slice(0, 10)}
              </strong>
            </div>
            <div>Gerado em: {formatDateTimeBr(createdAt)}</div>
          </div>
        </div>

        {/* 5 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 print-avoid-break">
          {kpiCards.map(card => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-slate-500">
                <span>{card.label}</span>
                <span className={`w-2 h-2 rounded-full ${card.dotColor}`} />
              </div>
              <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">{card.value}</div>
              <div className="mt-1.5 text-[11px] text-slate-600 leading-snug">{card.detail}</div>
            </div>
          ))}
        </div>

        {/* Entradas Diárias Empilhadas */}
        <StackedDailyBarChart
          title={`Entradas Diárias no WhatsApp (${data.analyzedChannelLabel})`}
          subtitle="Distribuição por dia e origem de aquisição"
          data={data.dailyEntries}
        />

        {/* Funil de Conversão + Engajamento por Canal */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 print-avoid-break">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Funil de Conversão & Desempenho Instagram vs. Facebook
            </h3>
            <span className="text-xs text-slate-500">Taxa de avanço etapa a etapa e comparação por canal</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Funil */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-800">Funil de Atendimento</div>
              {data.funnel.map(stage => {
                const widthPct = Math.max(4, Math.round((stage.count / maxFunnel) * 100))
                return (
                  <div key={stage.step} className="space-y-1">
                    <div className="text-xs font-medium text-slate-700">
                      {stage.step}. {stage.label}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-4 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${widthPct}%`, backgroundColor: stage.color }}
                        />
                      </div>
                      <div className="w-40 shrink-0 text-xs tabular-nums">
                        <strong className="text-slate-900">{stage.count}</strong>{' '}
                        <span className="text-slate-500">{stage.detail}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
              <p className="pt-1 text-[11px] text-slate-500">
                Etapa 2: diálogo e dúvidas (local, preço, rotina) · Etapa 3: intenção explícita de agendar ou contratar
              </p>
            </div>

            {/* Engajamento por Canal */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-800">Engajamento por Canal (Fluiu / Total)</div>
              {data.channelEngagement.map(ch => {
                const totalScale = Math.max(1, ...data.channelEngagement.map(c => c.total))
                const totalBarPct = Math.max(6, Math.round((ch.total / totalScale) * 100))
                const flowedBarPct = ch.total > 0 ? Math.round((ch.flowed / ch.total) * 100) : 0
                return (
                  <div key={ch.channel} className="space-y-1.5">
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
                          className="h-full rounded-md bg-blue-700"
                          style={{ width: `${flowedBarPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}

              <div className="pt-2 flex items-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-200" /> Total recebido
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" /> Fluiu conversa
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PÁGINA 2: Desfechos e Motivos + Raio-X + 4 Diagnósticos Práticos */}
      <section className="space-y-5 print-page-break">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 print-avoid-break">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-semibold text-slate-900">Desfechos e Motivos de Não Fechamento</h3>
            <span className="text-xs text-slate-500">
              Classificação consolidada dos {data.kpis.totalContacts} contatos do período
            </span>
          </div>

          <div className="space-y-2.5">
            {data.outcomes.map(item => {
              const barPct = Math.max(4, Math.round((item.count / maxOutcome) * 100))
              return (
                <div key={item.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-5 sm:col-span-4 text-slate-700 font-medium truncate" title={item.label}>
                    {item.label}
                  </div>
                  <div className="col-span-5 sm:col-span-6 h-4 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${barPct}%`, backgroundColor: item.color }}
                    />
                  </div>
                  <div className="col-span-2 text-right font-semibold text-slate-900 tabular-nums">
                    {item.count} <span className="text-slate-500 font-normal">({item.pct}%)</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Raio-X do Principal Gargalo */}
        {data.bottleneckXray && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 space-y-2.5 print-avoid-break">
            <h3 className="text-xs font-semibold text-amber-900">{data.bottleneckXray.title}</h3>
            <ul className="space-y-1.5 text-xs text-amber-950 list-disc list-inside leading-relaxed">
              {data.bottleneckXray.bullets.map((b, i) => (
                <li key={i}>
                  <strong>{b.label}:</strong> {maskPhonesInText(b.text, maskPhones)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 4 Diagnósticos & Recomendações Práticas (Grid 2x2) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 print-avoid-break">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Principais Diagnósticos & Recomendações Práticas
            </h3>
            <span className="text-xs text-slate-500">Ações para aumentar conversões sem elevar verba</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.diagnostics.map(diag => (
              <div
                key={diag.number}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-blue-700 text-white text-[11px] tabular-nums">
                    {diag.number}
                  </span>
                  <span>{diag.title}</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {maskPhonesInText(diag.body, maskPhones)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PÁGINAS 3+: Detalhamento Individual dos Leads */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden print-page-break print-clean">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Detalhamento Individual dos Leads (Lista Operacional para Follow-up)
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            Ordem cronológica · {data.leadDetails.length} contatos comerciais
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0f294a] text-white">
              <tr>
                <th className="px-3 py-2.5 font-medium w-8">#</th>
                <th className="px-3 py-2.5 font-medium w-24">Entrada</th>
                <th className="px-3 py-2.5 font-medium w-36">Lead / Contato</th>
                <th className="px-3 py-2.5 font-medium w-28">Origem</th>
                <th className="px-3 py-2.5 font-medium w-32">Etapa Funil</th>
                <th className="px-3 py-2.5 font-medium w-36">Motivo / Interesse</th>
                <th className="px-3 py-2.5 font-medium">Resumo da Conversa & Próximo Passo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.leadDetails.map(lead => {
                const originBadge = ORIGIN_PILL[lead.origin] ?? ORIGIN_PILL.organico
                return (
                  <tr key={lead.index} className="align-top print-avoid-break hover:bg-slate-50/70">
                    <td className="px-3 py-3 text-slate-500 tabular-nums font-medium">{lead.index}</td>
                    <td className="px-3 py-3 text-slate-600 tabular-nums whitespace-nowrap">{lead.entryAt}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{lead.contactName}</div>
                      <div className="text-slate-500 tabular-nums">
                        {maskPhonesInText(lead.phoneOrLid, maskPhones)}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${originBadge.className}`}
                      >
                        {originBadge.label}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${getFunnelStageBadgeClass(lead.funnelStage)}`}
                      >
                        {lead.funnelStage}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{lead.reason}</div>
                      <div className="text-slate-500 mt-0.5">{lead.interestDetail}</div>
                    </td>
                    <td className="px-3 py-3 space-y-1 leading-relaxed">
                      <p className="text-slate-700">{maskPhonesInText(lead.summary, maskPhones)}</p>
                      <p className="text-blue-700 font-medium">Ação: {lead.nextAction}</p>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
