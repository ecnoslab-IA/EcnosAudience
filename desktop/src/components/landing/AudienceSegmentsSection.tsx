import { useRef } from 'react'
import { Building2, Car, Compass, Scale, Sparkles, Sun } from 'lucide-react'
import { useSectionFocus } from './useLandingInteractions'

const MARQUEE_PHRASES = [
  'follow-up pronto às 08h',
  'zero disparo automático',
  'áudios transcritos 1x',
  'auditoria de execução',
  'blacklist antes de gravar',
]

const SEGMENT_COLS = [
  [
    {
      icon: Sparkles,
      niche: 'Clínicas Estéticas & Odonto',
      pain: 'Paciente manda áudio perguntando valor do protocolo, recebe preço seco e não agenda avaliação.',
      fix: 'Transcrição + fila de retomada elegante com ancoragem no diferencial clínico.',
    },
    {
      icon: Building2,
      niche: 'Imobiliárias & Incorporadoras',
      pain: 'Corretores atendem 30 leads por dia e esquecem compradores quentes que pediram planta.',
      fix: 'Auditoria diária aponta quais interessados pararam e cobra execução do time.',
    },
  ],
  [
    {
      icon: Compass,
      niche: 'Móveis Planejados & Arquitetura',
      pain: 'Orçamentos sob medida levam dias para fechar e morrem após o envio do PDF sem 2º toque.',
      fix: 'Follow-up consultivo calibrado no método Chris Voss sem soar robótico.',
    },
    {
      icon: Car,
      niche: 'Concessionárias & Revendas',
      pain: 'Leads de portal perguntam disponibilidade ou simulação e somem sem convite para visita.',
      fix: 'Link wa.me direto na mão do vendedor pela manhã para reativar negociações paradas.',
    },
  ],
  [
    {
      icon: Sun,
      niche: 'Energia Solar & Engenharia',
      pain: 'Cliente envia foto da conta de luz, recebe proposta e esfria por dúvida técnica não quebrada.',
      fix: 'Boletim semanal expõe as objeções reais que travam fechamento e ajusta o script.',
    },
    {
      icon: Scale,
      niche: 'Advocacia & Consultorias B2B',
      pain: 'Atendimento consultivo onde 1 único contrato recuperado já paga meses inteiros da assessoria.',
      fix: 'Sigilo total com Blacklist prévia, RLS por empresa e conformidade LGPD.',
    },
  ],
]

export function AudienceSegmentsSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const focused = useSectionFocus(sectionRef)

  return (
    <section
      id="para-quem"
      ref={sectionRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} border-t border-black/10 bg-[#F7F6F2] py-20 lg:py-28 scroll-mt-14`}
    >
      {/* Marquee contínuo estilo HeyClicky (.fb-marquee) */}
      <div className="marquee-wrap side-fade-mask mx-auto max-w-[1440px] overflow-hidden py-3 mb-12 border-y border-black/[0.06] bg-white/60">
        <div className="marquee-track flex items-center gap-8 font-mono-tabular text-xs sm:text-sm uppercase tracking-[0.14em]">
          {[0, 1].map(loopIdx => (
            <div key={loopIdx} className="flex items-center gap-8 shrink-0 pr-8">
              {MARQUEE_PHRASES.map((phrase, idx) => (
                <span
                  key={`${loopIdx}-${phrase}`}
                  className={`inline-flex items-center gap-3 ${
                    idx % 2 === 0 ? 'text-[#0B1220] font-semibold' : 'text-[#525B6C]'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#EA8C1E]" />
                  <span>{phrase}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45E07]">
              Para quem gera resultado imediato
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1220]">
              Operações de ticket alto onde cada conversa esquecida custa caro.
            </h2>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <div className="rounded-xl border border-black/12 bg-white px-4 py-2.5">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#525B6C]">
                Ticket Médio Ideal
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[#0B1220]">&gt; R$ 1.500</div>
            </div>
            <div className="rounded-xl border border-black/12 bg-white px-4 py-2.5">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#525B6C]">
                Volume Mínimo
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[#0B1220]">10+ leads / dia</div>
            </div>
          </div>
        </div>

        {/* Mural em 3 colunas estilo .fb-wall */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {SEGMENT_COLS.map((col, colIdx) => (
            <div
              key={colIdx}
              className={`space-y-4 ${colIdx === 1 ? 'md:mt-5' : ''}`}
            >
              {col.map(item => {
                const Icon = item.icon
                return (
                  <div
                    key={item.niche}
                    className="hover-lift rounded-2xl border border-black/10 bg-white p-5 sm:p-6 shadow-[0_8px_24px_-16px_rgba(11,18,32,0.16)]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 bg-[#F5F5F5]">
                        <Icon className="h-4 w-4 text-[#EA8C1E]" />
                      </span>
                      <h3 className="text-sm sm:text-base font-semibold tracking-tight text-[#0B1220]">
                        {item.niche}
                      </h3>
                    </div>

                    <div className="mt-4 space-y-2.5 text-xs sm:text-sm">
                      <div className="rounded-xl bg-rose-50/70 border border-rose-500/15 px-3 py-2 text-[#0B1220]">
                        <span className="block font-mono-tabular text-[10px] uppercase tracking-wider text-rose-700 mb-0.5">
                          Dor diária
                        </span>
                        {item.pain}
                      </div>

                      <div className="rounded-xl bg-[#0E9F6E]/8 border border-[#0E9F6E]/20 px-3 py-2 text-[#0B1220]">
                        <span className="block font-mono-tabular text-[10px] uppercase tracking-wider text-[#0B7A54] mb-0.5">
                          Resgate Ecnos
                        </span>
                        {item.fix}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
