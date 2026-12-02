import { useEffect, useState } from 'react'
import { ArrowUpRight, Lock, ShieldCheck } from 'lucide-react'
import ecnosIcon from '../../assets/ecnos-icone.png'
import { buildCommercialWhatsAppUrl } from './whatsappLink'

interface LandingNavbarProps {
  onGoToLogin: () => void
}

const NAV_LINKS = [
  { href: '#jornada', label: 'como funciona' },
  { href: '#manifesto', label: 'dores' },
  { href: '#para-quem', label: 'nichos' },
  { href: '#estrutura', label: 'modelo' },
  { href: '#faq', label: 'faq' },
]

function formatClock(): string {
  const now = new Date()
  return now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LandingNavbar({ onGoToLogin }: LandingNavbarProps) {
  const [clock, setClock] = useState<string>(() => formatClock())

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 15000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-[52px] border-b border-black/[0.07] bg-[#F5F5F5]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Esquerda: Marca + Navegação */}
        <div className="flex items-center gap-6">
          <a
            href="#topo"
            className="pressable inline-flex items-center gap-2 text-[#0B1220] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1220]/30 rounded-lg"
          >
            <img
              src={ecnosIcon}
              alt="EcnosAudience"
              className="h-7 w-7 rounded-lg bg-[#0B1220] object-contain p-0.5 shrink-0"
            />
            <span className="text-sm font-semibold tracking-tight text-[#0B1220]">
              EcnosAudience
            </span>
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-5 text-[13px] font-normal tracking-tight text-[#0B1220]/58"
          >
            {NAV_LINKS.map(item => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors duration-150 hover:text-[#0B1220]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Direita: Status macOS vivos + Relógio + Entrar + CTA */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Status 1 — Modo Passivo */}
          <div className="status-item relative hidden xl:flex items-center">
            <button
              type="button"
              aria-label="Status do motor passivo"
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-mono-tabular text-[#525B6C] hover:text-[#0B1220] cursor-default"
            >
              <span className="h-2 w-2 rounded-full bg-[#0E9F6E]" />
              <span>passivo</span>
            </button>
            <div className="status-pop absolute left-1/2 top-full z-50 pt-2">
              <div className="w-60 rounded-xl border border-black/12 bg-white p-3 text-left shadow-lg">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0B1220]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0E9F6E]" />
                  <span>Escuta 100% Passiva</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#525B6C]">
                  Zero disparos automáticos no WhatsApp. Grupos e contatos da Blacklist são descartados antes de gravar.
                </p>
              </div>
            </div>
          </div>

          {/* Status 2 — Equalizador de Áudio & Auditoria */}
          <div className="status-item relative hidden xl:flex items-center">
            <button
              type="button"
              aria-label="Transcrição de áudios ativa"
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-mono-tabular text-[#525B6C] hover:text-[#0B1220] cursor-default"
            >
              <span className="inline-flex h-3 items-end gap-[2px]" aria-hidden="true">
                <i className="eq-bar-1 block w-[2px] h-3 rounded-full bg-[#EA8C1E] not-italic" />
                <i className="eq-bar-2 block w-[2px] h-3 rounded-full bg-[#EA8C1E] not-italic" />
                <i className="eq-bar-3 block w-[2px] h-3 rounded-full bg-[#EA8C1E] not-italic" />
              </span>
              <span>áudios · rls</span>
            </button>
            <div className="status-pop absolute left-1/2 top-full z-50 pt-2">
              <div className="w-60 rounded-xl border border-black/12 bg-white p-3 text-left shadow-lg">
                <div className="text-[11px] font-semibold text-[#0B1220]">
                  Áudios Transcritos + Fila às 08h
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#525B6C]">
                  Áudios de entrada e saída viram contexto auditável com isolamento estrito por empresa (RLS).
                </p>
              </div>
            </div>
          </div>

          <span className="hidden lg:inline-block font-mono-tabular text-xs text-[#0B1220]/70 px-1">
            {clock}
          </span>

          <button
            type="button"
            onClick={onGoToLogin}
            className="pressable inline-flex items-center gap-1.5 rounded-full border border-black/14 bg-white/85 px-3 py-1.5 text-xs font-medium text-[#0B1220] hover:bg-white cursor-pointer"
          >
            <Lock className="h-3 w-3 text-[#525B6C]" />
            <span>Entrar</span>
          </button>

          <a
            href={buildCommercialWhatsAppUrl('diagnostico')}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable inline-flex items-center gap-1 rounded-full bg-[#0B1220] px-3.5 py-1.5 text-xs font-semibold text-[#F7F6F2] hover:bg-[#172136]"
          >
            <span className="hidden sm:inline">Agendar diagnóstico</span>
            <span className="sm:hidden">Diagnóstico</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#EA8C1E]" />
          </a>
        </div>
      </div>
    </header>
  )
}
