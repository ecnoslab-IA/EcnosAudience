import { useRef, useState } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { buildCommercialWhatsAppUrl } from './whatsappLink'
import { useSectionFocus, useSpringGloss } from './useLandingInteractions'

type PerspectiveMode = 'dono' | 'equipe'

const SPRINT_ITEMS = [
  'Conexão passiva via QR Code + configuração completa de Blacklist',
  'Mapeamento comercial (briefing, diferenciais, objeções e tom de voz)',
  '15 dias de auditoria ativa com transcrição de áudios',
  '3 a 5 lotes de Follow-up prontos para gerar resgates já nos primeiros 10 dias',
  'Diagnóstico inicial completo em reunião de entrega',
]

const MONTHLY_DELIVERABLES = [
  'Fila de Follow-up Pronta (Diária ou 3x/semana com link wa.me e copy)',
  'Auditoria de Execução automática (cruzamento real dos envios do time)',
  'Boletim Semanal toda segunda-feira com 2 casos reais comentados',
  'Reunião Mensal de Playbook (30–45 min) para ajustar scripts e KPIs',
]

const RETENTION_KPIS = [
  'Leads Quentes sem Retorno',
  'Taxa de Execução',
  'Taxa de Reengajamento',
  'Receita Recuperada Estimada',
]

export function CommercialStepsSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const monthlyBtnRef = useRef<HTMLAnchorElement>(null)
  const focused = useSectionFocus(sectionRef)
  useSpringGloss(monthlyBtnRef)

  const [mode, setMode] = useState<PerspectiveMode>('dono')

  return (
    <section
      id="estrutura"
      ref={sectionRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} relative border-t border-black/10 bg-[#EFEDE6]/75 py-20 lg:py-28 scroll-mt-14`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="text-center max-w-2xl mx-auto">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45E07]">
            Estrutura de Entrada &amp; Assessoria
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1220]">
            Comece validando valor em 15 dias antes da rotina mensal.
          </h2>

          {/* Toggle Liquid Glass estilo HeyClicky (.pr-toggle) */}
          <div className="mt-7 inline-flex items-center rounded-full liquid-glass-card p-1.5 gap-1">
            <button
              type="button"
              onClick={() => setMode('dono')}
              className={`pressable rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'dono'
                  ? 'bg-[#0B1220] text-[#F7F6F2]'
                  : 'text-[#525B6C] hover:text-[#0B1220]'
              }`}
            >
              Visão do Dono · ROI &amp; Auditoria
            </button>
            <button
              type="button"
              onClick={() => setMode('equipe')}
              className={`pressable rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'equipe'
                  ? 'bg-[#0B1220] text-[#F7F6F2]'
                  : 'text-[#525B6C] hover:text-[#0B1220]'
              }`}
            >
              Rotina do Time · 15 min/dia
            </button>
          </div>

          <p className="mt-4 text-sm text-[#525B6C] max-w-xl mx-auto">
            {mode === 'dono'
              ? 'Você enxerga exatamente quantos leads esfriaram, quem o time realmente abordou e quanto voltou para o caixa toda segunda-feira.'
              : 'Seu vendedor não preenche planilhas: abre a fila pronta às 08h, clica no link wa.me, cola a mensagem calibrada e conduz o fechamento.'}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Degrau 1 — Card Liquid Glass claro */}
          <div className="liquid-glass-card rounded-2xl p-7 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[#B45E07]">
                  Degrau 01 · Porta de Entrada
                </span>
                <span className="rounded-full border border-black/12 bg-white px-3 py-0.5 font-mono-tabular text-[11px] font-medium text-[#0B1220]">
                  15 dias
                </span>
              </div>

              <h3 className="mt-4 text-2xl font-bold tracking-tight text-[#0B1220]">
                Sprint de Auditoria e Resgate
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#525B6C]">
                Diagnóstico real do seu atendimento no WhatsApp com foco em gerar as primeiras vendas recuperadas ainda nos primeiros 10 dias.
              </p>

              <ul className="mt-6 space-y-3 border-t border-black/10 pt-6">
                {SPRINT_ITEMS.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-[#0B1220]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0E9F6E]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 pt-6 border-t border-black/10">
              <a
                href={buildCommercialWhatsAppUrl('sprint')}
                target="_blank"
                rel="noopener noreferrer"
                className="aqua-btn-silver pressable w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold"
              >
                <span>Solicitar Sprint de 15 dias</span>
                <ArrowUpRight className="h-4 w-4 text-[#EA8C1E]" />
              </a>
            </div>
          </div>

          {/* Degrau 2 — Card Obsidian Metálico */}
          <div className="os-win-dark rounded-2xl p-7 sm:p-8 text-[#F7F6F2] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[#EA8C1E]">
                  Degrau 02 · Operação Contínua
                </span>
                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-0.5 font-mono-tabular text-[11px] font-medium text-[#F7F6F2]">
                  4 entregáveis
                </span>
              </div>

              <h3 className="mt-4 text-2xl font-bold tracking-tight text-white">
                Assessoria Mensal de Recuperação
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Mantém a torneira comercial fechada para vazamentos mês a mês, unindo escuta passiva, curadoria humana e acompanhamento executivo.
              </p>

              <ul className="mt-6 space-y-3 border-t border-white/12 pt-6">
                {MONTHLY_DELIVERABLES.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-100">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                  4 KPIs acompanhados mensalmente
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {RETENTION_KPIS.map(kpi => (
                    <span
                      key={kpi}
                      className="rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      {kpi}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/12">
              <a
                ref={monthlyBtnRef}
                href={buildCommercialWhatsAppUrl('assessoria')}
                target="_blank"
                rel="noopener noreferrer"
                className="aqua-btn-amber pressable w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold"
              >
                <span>Agendar Diagnóstico da Operação</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
