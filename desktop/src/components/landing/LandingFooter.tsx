import { useRef } from 'react'
import { ArrowUpRight, Lock, ShieldCheck } from 'lucide-react'
import ecnosIcon from '../../assets/ecnos-icone.png'
import { buildCommercialWhatsAppUrl } from './whatsappLink'
import { useSectionFocus } from './useLandingInteractions'

interface LandingFooterProps {
  onGoToLogin: () => void
}

export function LandingFooter({ onGoToLogin }: LandingFooterProps) {
  const footerRef = useRef<HTMLElement>(null)
  const focused = useSectionFocus(footerRef)

  return (
    <footer
      ref={footerRef}
      className={`sec-focus ${focused ? '' : 'sec-dim'} bg-[#0B1220] text-[#F7F6F2] pb-20 md:pb-0`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-16 lg:py-24">
        <div className="os-win-dark p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA8C1E]">
              Diagnóstico Comercial
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-white">
              Descubra hoje quantas vendas estão paradas no seu WhatsApp.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
              Converse diretamente conosco para avaliar o volume de leads da sua operação e começar pelo Sprint de 15 dias em modo 100% passivo.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
            <a
              href={buildCommercialWhatsAppUrl('diagnostico')}
              target="_blank"
              rel="noopener noreferrer"
              className="aqua-btn-amber pressable inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold"
            >
              <span>Falar no WhatsApp Agora</span>
              <ArrowUpRight className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={onGoToLogin}
              className="pressable inline-flex items-center justify-center gap-2 rounded-full border border-white/18 bg-white/[0.06] px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.12] cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5 text-slate-300" />
              <span>Acessar Portal do Cliente</span>
            </button>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <img
              src={ecnosIcon}
              alt="EcnosAudience"
              className="h-7 w-7 rounded-lg bg-white/5 object-contain p-0.5"
            />
            <div>
              <span className="font-semibold text-white">EcnosAudience</span>
              <span className="mx-2 text-slate-600">·</span>
              <span>Inteligência Comercial &amp; Resgate de Leads no WhatsApp</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#4ADE80]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>RLS · LGPD · Modo 100% Passivo</span>
            </span>
            <button
              type="button"
              onClick={onGoToLogin}
              className="text-slate-300 hover:text-white underline underline-offset-4 cursor-pointer"
            >
              Entrar no Portal
            </button>
          </div>
        </div>
      </div>

      {/* Barra Mobile estilo Control Center (.mcc-nav) */}
      <nav
        aria-label="Atalhos rápidos mobile"
        className="md:hidden fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-1 rounded-full liquid-glass-card border border-black/15 px-2 py-1.5 shadow-lg"
      >
        <a
          href="#topo"
          className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#0B1220]"
        >
          início
        </a>
        <a
          href="#jornada"
          className="rounded-full px-3 py-1.5 text-[11px] font-medium text-[#525B6C]"
        >
          fluxo
        </a>
        <a
          href="#estrutura"
          className="rounded-full px-3 py-1.5 text-[11px] font-medium text-[#525B6C]"
        >
          modelo
        </a>
        <button
          type="button"
          onClick={onGoToLogin}
          className="rounded-full bg-[#0B1220] px-3 py-1.5 text-[11px] font-semibold text-[#F7F6F2] cursor-pointer"
        >
          entrar
        </button>
      </nav>
    </footer>
  )
}
