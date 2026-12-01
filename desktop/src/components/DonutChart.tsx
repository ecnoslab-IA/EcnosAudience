import { useState } from 'react'

export type DonutSegment = {
  id: string
  label: string
  value: number
  color: string
}

type Props = {
  title: string
  subtitle?: string
  centerLabel: string
  segments: DonutSegment[]
}

export function DonutChart({ title, subtitle, centerLabel, segments }: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const size = 152
  const strokeWidth = 22
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0)

  const activeSegment = hoveredId ? segments.find(s => s.id === hoveredId) ?? null : null
  const displayValue = activeSegment ? activeSegment.value : total
  const displayPct =
    activeSegment && total > 0 ? `${Math.round((activeSegment.value / total) * 100)}%` : centerLabel

  let cumulativeOffset = 0

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 card-enter">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
            role="img"
            aria-label={title}
          >
            {/* Base ring */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={strokeWidth}
            />

            {total > 0 &&
              segments.map(seg => {
                const value = Math.max(0, seg.value)
                if (value === 0) return null
                const fraction = value / total
                const arcLength = fraction * circumference
                const dashArray = `${arcLength} ${circumference - arcLength}`
                const dashOffset = -cumulativeOffset
                cumulativeOffset += arcLength

                const isHovered = hoveredId === seg.id
                const isDimmed = hoveredId !== null && !isHovered

                return (
                  <circle
                    key={seg.id}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    opacity={isDimmed ? 0.38 : 1}
                    className="donut-segment cursor-pointer"
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                )
              })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
            <span className="text-2xl font-semibold text-slate-900 leading-none">
              {total === 0 ? 0 : displayValue}
            </span>
            <span className="text-[11px] font-medium text-slate-500 mt-1 truncate max-w-full">
              {total === 0 ? 'Sem dados' : displayPct}
            </span>
          </div>
        </div>

        {/* Legenda interativa */}
        <div className="flex-1 w-full space-y-2">
          {segments.map(seg => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0
            const isHovered = hoveredId === seg.id
            return (
              <button
                key={seg.id}
                type="button"
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isHovered ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-700 font-medium truncate">{seg.label}</span>
                </span>
                <span className="text-slate-900 font-semibold tabular-nums shrink-0">
                  {seg.value} <span className="text-slate-400 font-normal">({pct}%)</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
