import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useSectionFocus } from './useLandingInteractions'

const FAQS = [
  {
    q: 'Existe risco de banimento do WhatsApp da empresa?',
    a: 'Quase zero — justamente porque a EcnosAudience opera em modo 100% passivo. Nós nunca fazemos disparos automáticos nem usamos robôs enviando mensagens pelo seu número. O vendedor continua copiando e enviando manualmente no próprio WhatsApp comercial.',
  },
  {
    q: 'Como funciona a privacidade de conversas pessoais, grupos e LGPD?',
    a: 'Antes de iniciar a operação, cadastramos na Blacklist todos os números pessoais, familiares, sócios e fornecedores. No próprio webhook de entrada, grupos (@g.us), status e números da Blacklist são descartados antes mesmo de gravar texto ou baixar áudio. Além disso, cada empresa tem isolamento estrito por client_id (RLS) no banco de dados.',
  },
  {
    q: 'Qual a diferença para um chatbot ou um CRM tradicional?',
    a: 'Chatbots tentam atender por você e frequentemente irritam leads de ticket alto; CRMs exigem que o vendedor preencha etapas manualmente — o que quase nunca acontece na correria do dia a dia. A EcnosAudience lê o que já acontece no seu WhatsApp sem atrapalhar ninguém e entrega a lista pronta do que fazer hoje.',
  },
  {
    q: 'Quanto tempo minha equipe precisa dedicar por dia?',
    a: 'Cerca de 10 a 15 minutos pela manhã para abrir os links wa.me da fila priorizada, colar as mensagens sugeridas e dar sequência quando os leads responderem. Nós fazemos toda a triagem, transcrição de áudios, redação e auditoria de execução nos bastidores.',
  },
]

export function FaqSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const focused = useSectionFocus(sectionRef)
  const [openIdx, setOpenIdx] = useState<number | null>(0)

  return (
    <section
      id="faq"
      ref={sectionRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} border-t border-black/10 bg-[#F5F5F5] py-20 lg:py-28 scroll-mt-14`}
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-10">
        <div className="text-center max-w-xl mx-auto">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45E07]">
            Perguntas Frequentes
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1220]">
            Segurança, privacidade e rotina sem atrito.
          </h2>
        </div>

        {/* Cards brancos 8px estilo HeyClicky (.faq-item) */}
        <div className="mt-12 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx
            const panelId = `faq-panel-${idx}`
            const buttonId = `faq-trigger-${idx}`

            return (
              <div
                key={item.q}
                className="rounded-xl border border-black/[0.08] bg-white p-5 shadow-2xs"
              >
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="pressable flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="text-base sm:text-lg font-semibold tracking-tight text-[#0B1220]">
                    {item.q}
                  </span>
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/12 bg-[#F5F5F5] text-[#0B1220] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      isOpen ? 'rotate-45' : 'rotate-0'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  data-open={isOpen ? 'true' : 'false'}
                  className="faq-panel"
                >
                  <div className="faq-panel-inner">
                    <p className="pt-3 pr-8 text-sm sm:text-base leading-relaxed text-[#525B6C]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
