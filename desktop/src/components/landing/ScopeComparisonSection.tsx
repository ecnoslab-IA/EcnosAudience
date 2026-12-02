import { useRef } from 'react'
import { Check, X } from 'lucide-react'
import { useSectionFocus } from './useLandingInteractions'

const WHAT_IT_IS = [
  'Assessoria recorrente de Inteligência Comercial e Resgate de Leads.',
  'Escuta 100% passiva com transcrição automática de áudios (entrada e saída).',
  'Fila diária pronta para o vendedor copiar e enviar manualmente no WhatsApp.',
  'Auditoria de execução + boletim semanal com exemplos reais comentados.',
]

const WHAT_IT_IS_NOT = [
  'NÃO é chatbot ou robô respondendo seus clientes automaticamente.',
  'NÃO faz disparos em massa nem coloca o número da empresa em risco.',
  'NÃO é um CRM complexo que obriga o vendedor a preencher formulários.',
  'NÃO terceiriza o seu vendedor — organiza e audita a equipe que você já tem.',
]

const RESPONSIBILITY_ROWS = [
  {
    us: 'Monitorar continuamente textos e áudios comerciais (em modo passivo).',
    client: 'Manter o WhatsApp conectado e informar troca de número.',
  },
  {
    us: 'Filtrar curiosos e isolar leads reais que esfriaram com potencial.',
    client: 'Copiar e enviar manualmente as mensagens de follow-up sugeridas.',
  },
  {
    us: 'Redigir a abordagem calibrada no tom de voz e briefing da sua empresa.',
    client: 'Conduzir a negociação e fechar a venda quando o lead responder.',
  },
  {
    us: 'Auditar a taxa de execução e entregar o boletim semanal de qualidade.',
    client: 'Aplicar os ajustes de script recomendados com o time comercial.',
  },
]

export function ScopeComparisonSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const focused = useSectionFocus(sectionRef)

  return (
    <section
      ref={sectionRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} os-dot-canvas border-t border-black/10 py-20 lg:py-28`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="max-w-2xl">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45E07]">
            Clareza Operacional
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1220]">
            Tecnologia nos bastidores. Controle humano na linha de frente.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-[#0E9F6E]/25 bg-white p-6 sm:p-7 shadow-xs">
            <div className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#0B7A54]">
              O que é a EcnosAudience
            </div>
            <ul className="mt-5 space-y-3.5">
              {WHAT_IT_IS.map(line => (
                <li key={line} className="flex items-start gap-3 text-sm text-[#0B1220]">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0E9F6E]/12 text-[#0B7A54]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-black/12 bg-white/80 p-6 sm:p-7">
            <div className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              O que NÃO fazemos (por princípio)
            </div>
            <ul className="mt-5 space-y-3.5">
              {WHAT_IT_IS_NOT.map(line => (
                <li key={line} className="flex items-start gap-3 text-sm text-[#0B1220]">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/12 text-rose-700">
                    <X className="h-3.5 w-3.5" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Janela OS: Regra de Ouro */}
        <div className="os-win mt-10 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 px-5 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] border border-black/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] border border-black/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] border border-black/15" />
              </div>
              <h3 className="text-sm font-semibold text-[#0B1220]">
                Divisão Clara de Responsabilidades
              </h3>
            </div>
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#B45E07] font-semibold">
              Regra de Ouro
            </span>
          </div>

          <div className="bg-white divide-y divide-black/8">
            <div className="hidden sm:grid sm:grid-cols-2 bg-[#F7F6F2] px-6 py-3 text-[11px] font-mono-tabular uppercase tracking-wider text-[#525B6C]">
              <div>O que nós fazemos (Nossa Operação)</div>
              <div>O que sua equipe faz (Seu Time)</div>
            </div>
            {RESPONSIBILITY_ROWS.map(row => (
              <div
                key={row.us}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6 px-6 py-4 text-sm"
              >
                <div className="text-[#0B1220]">
                  <span className="sm:hidden block font-mono-tabular text-[10px] uppercase tracking-wider text-[#B45E07] mb-1">
                    Nossa operação
                  </span>
                  {row.us}
                </div>
                <div className="text-[#525B6C]">
                  <span className="sm:hidden block font-mono-tabular text-[10px] uppercase tracking-wider text-[#525B6C] mb-1">
                    Sua equipe
                  </span>
                  {row.client}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
