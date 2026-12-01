import { useState } from 'react'
import type { DailyEntryPoint } from '../lib/types'

type Props = {
  title: string
  subtitle?: string
  data: DailyEntryPoint[]
}

export function StackedDailyBarChart({ title, subtitle, data }: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const maxTotal = Math.max(4, ...data.map(d => d.total))
  const stepMax = maxTotal <= 5 ? 6 : Math.ceil(maxTotal / 2) * 2
  const ticks = [0, Math.round(stepMax / 3), Math.round((stepMax * 2) / 3), stepMax]
  const uniqueTicks = Array.from(new Set(ticks)).sort((a, b) => b - a)

  const hovered = hoveredIdx !== null ? data[hoveredIdx] ?? null : null

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 print-avoid-break">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>

        {hovered && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 tabular-nums no-print">
            <strong className="text-slate-900">{hovered.label}:</strong> {hovered.instagramAds} Instagram ·{' '}
            {hovered.facebookAds} Facebook · {hovered.organic} Orgânico
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-slate-400">
          Sem entradas registradas no período selecionado.
        </div>
      ) : (
        <div className="relative pt-5">
          {/* Grade horizontal com escala Y */}
          <div className="relative h-44 flex">
            <div className="w-7 shrink-0 flex flex-col justify-between text-[11px] text-slate-400 tabular-nums pr-2 text-right pb-6">
              {uniqueTicks.map(t => (
                <span key={t}>{t}</span>
              ))}
            </div>

            <div className="relative flex-1 flex flex-col">
              {/* Linhas de fundo */}
              <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none">
                {uniqueTicks.map(t => (
                  <div key={t} className="w-full border-b border-slate-100" />
                ))}
              </div>

              {/* Barras */}
              <div className="relative z-10 flex-1 flex items-end gap-1.5 sm:gap-2.5 pb-6 px-1">
                {data.map((day, idx) => {
                  const igPct = (day.instagramAds / stepMax) * 100
                  const fbPct = (day.facebookAds / stepMax) * 100
                  const orgPct = (day.organic / stepMax) * 100
                  const isHovered = hoveredIdx === idx

                  return (
                    <div
                      key={day.label}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="flex-1 min-w-[20px] h-full flex flex-col items-center justify-end group relative cursor-default"
                    >
                      {day.total > 0 && (
                        <span className="text-[11px] font-semibold text-slate-700 tabular-nums mb-1">
                          {day.total}
                        </span>
                      )}

                      <div
                        className={`w-full max-w-[34px] flex flex-col-reverse rounded-t-md overflow-hidden transition-opacity duration-150 ${
                          hoveredIdx !== null && !isHovered ? 'opacity-60' : 'opacity-100'
                        }`}
                        style={{ height: `${Math.min(100, igPct + fbPct + orgPct)}%` }}
                      >
                        {day.instagramAds > 0 && (
                          <div
                            style={{ height: `${(day.instagramAds / Math.max(1, day.total)) * 100}%` }}
                            className="w-full bg-blue-700"
                            title={`Instagram Ads: ${day.instagramAds}`}
                          />
                        )}
                        {day.facebookAds > 0 && (
                          <div
                            style={{ height: `${(day.facebookAds / Math.max(1, day.total)) * 100}%` }}
                            className="w-full bg-sky-500"
                            title={`Facebook Ads: ${day.facebookAds}`}
                          />
                        )}
                        {day.organic > 0 && (
                          <div
                            style={{ height: `${(day.organic / Math.max(1, day.total)) * 100}%` }}
                            className="w-full bg-emerald-500"
                            title={`Orgânico / Direto: ${day.organic}`}
                          />
                        )}
                      </div>

                      <span className="absolute -bottom-0.5 text-[11px] text-slate-500 tabular-nums">
                        {day.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Legenda */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" />
              Instagram Ads (Meta)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
              Facebook Ads (Meta)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              Entrada Direta / Orgânico
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
