import { useRef } from 'react'
import { useSectionFocus } from './useLandingInteractions'

export function CommercialManifestoSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const focused = useSectionFocus(sectionRef)

  return (
    <section
      id="manifesto"
      ref={sectionRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} border-t border-black/10 bg-[#F5F5F5] py-20 lg:py-28 scroll-mt-14`}
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-10">
        <div className="text-center mb-10">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45E07]">
            Por que as empresas perdem vendas todo dia
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1220]">
            O problema raramente é falta de lead.{' '}
            <span className="font-serif-editorial font-normal text-4xl sm:text-5xl text-[#B45E07]">
              É falta de auditoria e retomada.
            </span>
          </h2>
        </div>

        {/* Janela estilo Apple Notes (inspirada no manifesto do heyclicky.com) */}
        <div className="os-win overflow-hidden">
          <div className="flex items-center justify-between border-b border-black/8 px-4 py-2.5">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57] border border-black/15" />
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E] border border-black/15" />
              <span className="h-3 w-3 rounded-full bg-[#28C840] border border-black/15" />
            </div>
            <span className="font-mono-tabular text-[11px] text-[#525B6C]">
              nota-comercial.txt
            </span>
          </div>

          <div className="bg-[#FFFBEB]/75 p-6 sm:p-10 space-y-5 text-[15px] sm:text-lg leading-relaxed text-[#0B1220]">
            <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#B45E07]">
              diagnóstico real de operação comercial no whatsapp
            </p>

            <p>
              Todo mês, empresas de ticket alto investem pesado em tráfego pago, indicações e time comercial. O cliente chega interessado no WhatsApp — mas a rotina é implacável: chegam 30 mensagens juntas, áudios longos de 2 minutos e pedidos de orçamento no meio da tarde.
            </p>

            <p>
              O vendedor joga o preço seco para responder rápido. O cliente pensa para decidir, a conversa desce na lista do WhatsApp e <strong>morre no esquecimento</strong>. Enquanto isso, o dono não tem tempo de ler e ouvir 100 conversas por dia para descobrir onde o dinheiro está vazando.
            </p>

            <p>
              <span className="font-serif-editorial text-2xl sm:text-[26px] text-[#B45E07]">
                Chatbots irritam clientes de alto valor. CRMs tradicionais viram cemitério de campos que o vendedor não preenche.
              </span>
            </p>

            <p className="text-[#525B6C]">
              Por isso criamos a <strong className="text-[#0B1220]">EcnosAudience</strong>: tecnologia silenciosa que escuta e transcreve o atendimento sem atrapalhar ninguém, combinada a curadoria humana para entregar todo dia o plano de ação pronto — e cobrar execução toda segunda-feira.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
