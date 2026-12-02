import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  Copy,
  Lock,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { buildCommercialWhatsAppUrl } from './whatsappLink'
import { useSpringGloss } from './useLandingInteractions'

interface DesktopCanvasHeroProps {
  onGoToLogin: () => void
}

const HERO_ROTATE_WORDS = ['recupera', 'audita', 'resgata', 'organiza']

interface DraggableWinProps {
  title: string
  dark?: boolean
  className?: string
  zIndex: number
  resetCounter: number
  onBringToFront: () => void
  onMoved: () => void
  children: ReactNode
}

/**
 * Janela estilo macOS inspirada no Hero do heyclicky.com,
 * aprimorada para mover em GPU (translate3d) sem re-render por frame.
 */
function DraggableOsWindow({
  title,
  dark = false,
  className = '',
  zIndex,
  resetCounter,
  onBringToFront,
  onMoved,
  children,
}: DraggableWinProps) {
  const winRef = useRef<HTMLDivElement>(null)
  const offsetRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    offsetRef.current = { x: 0, y: 0 }
    if (winRef.current) {
      winRef.current.style.transform = 'translate3d(0px, 0px, 0)'
    }
  }, [resetCounter])

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    onBringToFront()

    const win = winRef.current
    if (!win) return

    const handle = e.currentTarget
    try {
      handle.setPointerCapture(e.pointerId)
    } catch {
      // fallback se captura falhar
    }

    const startX = e.clientX
    const startY = e.clientY
    const originX = offsetRef.current.x
    const originY = offsetRef.current.y
    let moved = false

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
        moved = true
        onMoved()
      }
      const nx = originX + dx
      const ny = originY + dy
      offsetRef.current = { x: nx, y: ny }
      win.style.transform = `translate3d(${nx}px, ${ny}px, 0)`
    }

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  return (
    <div
      ref={winRef}
      onPointerDown={onBringToFront}
      style={{ zIndex }}
      className={`${dark ? 'os-win-dark text-[#F7F6F2]' : 'os-win text-[#0B1220]'} ${className}`}
    >
      {/* Barra de título arrastável */}
      <div
        onPointerDown={handlePointerDown}
        style={{ touchAction: 'none' }}
        title="Arraste a janela pela área de trabalho"
        className={`flex items-center justify-between px-2.5 py-1.5 select-none cursor-grab active:cursor-grabbing ${
          dark ? 'border-b border-white/10' : 'border-b border-black/8'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] border border-black/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] border border-black/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] border border-black/15" />
        </div>
        <span
          className={`font-mono-tabular text-[10px] tracking-tight truncate max-w-[145px] ${
            dark ? 'text-slate-400' : 'text-[#525B6C]'
          }`}
        >
          {title}
        </span>
      </div>
      <div className="p-3">{children}</div>
    </div>
  )
}

type DemoTabId = 'perdida' | 'auditoria' | 'fila'

const DEMO_TABS: { id: DemoTabId; label: string }[] = [
  { id: 'perdida', label: '1. Conversa esfriou' },
  { id: 'auditoria', label: '2. Onde perdeu a venda' },
  { id: 'fila', label: '3. Fila pronta às 08h' },
]

export function DesktopCanvasHero({ onGoToLogin }: DesktopCanvasHeroProps) {
  const prefersReducedMotion = useReducedMotion()
  const primaryBtnRef = useRef<HTMLAnchorElement>(null)
  useSpringGloss(primaryBtnRef)

  const [typedWord, setTypedWord] = useState(HERO_ROTATE_WORDS[0])
  const [activeTab, setActiveTab] = useState<DemoTabId>('perdida')
  const [copiedDemo, setCopiedDemo] = useState(false)

  // Controle de z-index e reset das 4 janelas arrastáveis
  const [zOrders, setZOrders] = useState([12, 13, 14, 15])
  const [hasDragged, setHasDragged] = useState(false)
  const [resetCounter, setResetCounter] = useState(0)
  const topZRef = useRef(20)

  function bringToFront(idx: number) {
    topZRef.current += 1
    const nextZ = topZRef.current
    setZOrders(prev => prev.map((z, i) => (i === idx ? nextZ : z)))
  }

  // Typewriter humanizado (#rotate-target do heyclicky)
  useEffect(() => {
    if (prefersReducedMotion) {
      setTypedWord(HERO_ROTATE_WORDS[0])
      return
    }

    let wordIdx = 0
    let charIdx = HERO_ROTATE_WORDS[0].length
    let phase: 'typing' | 'holding' | 'deleting' = 'holding'
    let timer = 0

    const step = () => {
      const target = HERO_ROTATE_WORDS[wordIdx]
      if (phase === 'typing') {
        charIdx += 1
        setTypedWord(target.slice(0, charIdx))
        if (charIdx >= target.length) {
          phase = 'holding'
          timer = window.setTimeout(step, 1650)
        } else {
          timer = window.setTimeout(step, 62 + Math.random() * 52)
        }
      } else if (phase === 'holding') {
        phase = 'deleting'
        timer = window.setTimeout(step, 1200)
      } else {
        charIdx -= 1
        setTypedWord(target.slice(0, Math.max(0, charIdx)))
        if (charIdx <= 0) {
          phase = 'typing'
          wordIdx = (wordIdx + 1) % HERO_ROTATE_WORDS.length
          timer = window.setTimeout(step, 240)
        } else {
          timer = window.setTimeout(step, 34 + Math.random() * 24)
        }
      }
    }

    timer = window.setTimeout(step, 1100)
    return () => window.clearTimeout(timer)
  }, [prefersReducedMotion])

  async function handleCopyDemo() {
    const text =
      'Oi Marina! Vi que você mandou áudio pedindo detalhes do procedimento na terça e acabou ficando corrido. Quer que eu separe um horário de avaliação esta semana ou prefere retomar no início do mês?'
    try {
      await navigator.clipboard?.writeText(text)
    } catch {
      // ignora em contextos sem permissão
    }
    setCopiedDemo(true)
    window.setTimeout(() => setCopiedDemo(false), 2000)
  }

  return (
    <section id="topo" className="os-dot-canvas relative pt-14 border-b border-black/[0.08]">
      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-10 pb-14 lg:pt-14 lg:pb-20">
        {/* ==================== 4 JANELAS ARRASTÁVEIS (DESKTOP >= 1280px) ==================== */}
        <div className="hidden xl:block">
          {/* Janela 1 — Superior Esquerda */}
          <DraggableOsWindow
            title="lead-esfriando.wa"
            zIndex={zOrders[0]}
            resetCounter={resetCounter}
            onBringToFront={() => bringToFront(0)}
            onMoved={() => setHasDragged(true)}
            className="absolute left-3 xl:left-8 top-8 w-[224px] xl:w-[260px]"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold">Marina A.</span>
                <span className="font-mono-tabular text-[10px] text-[#525B6C]">48h atrás</span>
              </div>
              <div className="rounded-lg bg-white border border-black/8 px-2.5 py-1.5 flex items-center gap-2 text-[11px]">
                <Mic className="h-3.5 w-3.5 text-[#0E9F6E] shrink-0" />
                <span className="font-mono-tabular font-medium">Áudio 0:42</span>
                <span className="text-[#525B6C] truncate">“Qual o valor?”</span>
              </div>
              <div className="rounded-lg bg-[#EA8C1E]/12 border border-[#EA8C1E]/30 px-2.5 py-1.5 flex items-center justify-between text-[10px] font-medium text-[#9A4E04]">
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 text-[#EA8C1E]" />
                  Sem follow-up
                </span>
                <span className="font-mono-tabular font-bold">R$ 4.800</span>
              </div>
            </div>
          </DraggableOsWindow>

          {/* Janela 2 — Superior Direita (Obsidian Segurança) */}
          <DraggableOsWindow
            title="blacklist-lgpd.sys"
            dark
            zIndex={zOrders[1]}
            resetCounter={resetCounter}
            onBringToFront={() => bringToFront(1)}
            onMoved={() => setHasDragged(true)}
            className="absolute right-3 xl:right-8 top-10 w-[224px] xl:w-[260px]"
          >
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                  Modo 100% Passivo
                </span>
                <span className="font-mono-tabular text-[10px] text-[#4ADE80]">0 disparos</span>
              </div>
              <div className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Ban className="h-3 w-3 text-rose-400" />
                  @g.us &amp; pessoais
                </span>
                <span className="font-mono-tabular text-rose-300">descartado</span>
              </div>
            </div>
          </DraggableOsWindow>

          {/* Janela 3 — Inferior Esquerda */}
          <DraggableOsWindow
            title="fila-08h00.md"
            zIndex={zOrders[2]}
            resetCounter={resetCounter}
            onBringToFront={() => bringToFront(2)}
            onMoved={() => setHasDragged(true)}
            className="absolute left-4 xl:left-10 top-[350px] w-[224px] xl:w-[264px]"
          >
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="rounded bg-[#EA8C1E]/18 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#B45E07]">
                  QUENTE
                </span>
                <span className="font-mono-tabular text-[10px] text-[#0B7A54]">wa.me/5562…</span>
              </div>
              <p className="text-[11px] leading-snug text-[#525B6C]">
                Copy calibrada pronta para o vendedor enviar manualmente hoje cedo.
              </p>
            </div>
          </DraggableOsWindow>

          {/* Janela 4 — Inferior Direita */}
          <DraggableOsWindow
            title="boletim-segunda.pdf"
            zIndex={zOrders[3]}
            resetCounter={resetCounter}
            onBringToFront={() => bringToFront(3)}
            onMoved={() => setHasDragged(true)}
            className="absolute right-4 xl:right-10 top-[340px] w-[224px] xl:w-[264px]"
          >
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <TrendingUp className="h-3.5 w-3.5 text-[#0E9F6E]" />
                  Disciplina semanal
                </span>
                <span className="font-mono-tabular text-[10px] text-[#0B7A54]">11/15</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-lg bg-white border border-black/8 px-2 py-1.5">
                  <div className="text-[9px] uppercase text-[#525B6C]">Execução</div>
                  <div className="font-mono-tabular text-sm font-bold">73%</div>
                </div>
                <div className="rounded-lg bg-[#0E9F6E]/10 border border-[#0E9F6E]/25 px-2 py-1.5">
                  <div className="text-[9px] uppercase text-[#0B7A54]">Resgate</div>
                  <div className="font-mono-tabular text-sm font-bold text-[#0B7A54]">R$ 24,6k</div>
                </div>
              </div>
            </div>
          </DraggableOsWindow>
        </div>

        {/* ==================== EIXO CENTRAL DO HERO ==================== */}
        <div className="relative z-10 mx-auto max-w-[540px] xl:max-w-[640px] text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-white/90 px-3.5 py-1 font-mono-tabular text-[11px] font-medium text-[#525B6C] shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0E9F6E]" />
              <span>auditoria comercial · whatsapp 100% passivo</span>
            </span>

            {hasDragged && (
              <button
                type="button"
                onClick={() => {
                  setResetCounter(c => c + 1)
                  setHasDragged(false)
                }}
                className="pressable hidden xl:inline-flex items-center gap-1 rounded-full border border-black/12 bg-white px-2.5 py-1 font-mono-tabular text-[10px] font-medium text-[#0B1220] hover:bg-black/5 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>reorganizar mesa</span>
              </button>
            )}
          </div>

          <h1 className="mt-5 text-[34px] sm:text-5xl xl:text-[56px] font-semibold tracking-[-0.035em] leading-[1.06] text-[#0B1220] text-balance">
            Seu comercial perde vendas no WhatsApp. A Ecnos{' '}
            <span className="inline-flex items-baseline font-serif-editorial font-normal text-[40px] sm:text-[56px] xl:text-[64px] text-[#B45E07]">
              {typedWord}
              {!prefersReducedMotion && (
                <span
                  aria-hidden="true"
                  className="ml-0.5 inline-block h-[0.75em] w-[2px] bg-[#EA8C1E] animate-pulse"
                />
              )}
            </span>{' '}
            todo dia.
          </h1>

          <p className="mt-4 mx-auto max-w-xl text-sm sm:text-base xl:text-lg leading-relaxed text-[#525B6C]">
            Monitoramos o WhatsApp da sua empresa em <strong className="text-[#0B1220]">modo 100% passivo</strong> para encontrar dinheiro parado em conversas esfriadas, auditar onde o atendimento falha e entregar toda manhã quem retomar — com a mensagem pronta.
          </p>

          {/* 2 Botões Aqua Pill estilo HeyClicky */}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <div className="flex flex-col items-center gap-1.5">
              <a
                ref={primaryBtnRef}
                href={buildCommercialWhatsAppUrl('diagnostico')}
                target="_blank"
                rel="noopener noreferrer"
                className="aqua-btn-primary pressable inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm sm:text-[15px] font-semibold tracking-tight"
              >
                <span>Agendar diagnóstico no WhatsApp</span>
                <ArrowUpRight className="h-4 w-4 text-[#EA8C1E]" />
              </a>
              <span className="font-mono-tabular text-[11px] text-[#525B6C]">
                sprint de 15 dias · validação sem risco
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onGoToLogin}
                className="aqua-btn-silver pressable inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm sm:text-[15px] font-medium tracking-tight cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-[#525B6C]" />
                <span>Já sou cliente · Entrar</span>
              </button>
              <span className="font-mono-tabular text-[11px] text-[#525B6C]">
                portal isolado · rls &amp; lgpd
              </span>
            </div>
          </div>

          <p className="mt-3 hidden xl:block font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[#525B6C]/80">
            Dica: arraste as janelas ao lado pela tela
          </p>
        </div>

        {/* ==================== JANELA CENTRAL INTERATIVA (ESTILO hello.mov) ==================== */}
        <div className="relative z-10 mx-auto mt-10 max-w-3xl">
          <div className="os-win overflow-hidden">
            {/* Toolbar da janela com abas interativas */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#FF5F57] border border-black/15" />
                  <span className="h-3 w-3 rounded-full bg-[#FEBC2E] border border-black/15" />
                  <span className="h-3 w-3 rounded-full bg-[#28C840] border border-black/15" />
                </div>
                <span className="ml-2 font-mono-tabular text-xs font-medium text-[#525B6C]">
                  raiox-atendimento.app
                </span>
              </div>

              <div role="tablist" aria-label="Etapas do atendimento" className="flex flex-wrap gap-1.5">
                {DEMO_TABS.map(tab => {
                  const selected = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`pressable rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer ${
                        selected
                          ? 'bg-[#0B1220] text-[#F7F6F2]'
                          : 'bg-white/80 text-[#525B6C] border border-black/10 hover:text-[#0B1220]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Corpo vivo da janela central */}
            <div className="bg-white p-5 sm:p-7">
              {activeTab === 'perdida' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  <div className="md:col-span-7 space-y-3">
                    {/* Bolha azul estilo HeyClicky */}
                    <div className="rounded-2xl rounded-tl-sm border border-[#221898]/20 bg-gradient-to-b from-[#EDF4FF] via-[#D6E7FF] to-[#CBE8FF] p-3.5 text-left shadow-sm">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#1E3A8A] mb-1">
                        <span>LEAD · ÁUDIO (0:42)</span>
                        <span className="shrink-0">Ter · 14:18</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#0B1220]">
                        “Oi! Vi o anúncio de vocês, quanto fica o protocolo completo e tem horário essa semana?”
                      </p>
                    </div>

                    {/* Resposta seca do vendedor */}
                    <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#0B1220] p-3.5 text-left text-xs sm:text-sm text-[#F7F6F2]">
                      “Oi Marina! Fica R$ 4.800 em até 6x no cartão. Qualquer dúvida me avisa.”
                    </div>
                  </div>

                  <div className="md:col-span-5 rounded-xl border border-[#EA8C1E]/35 bg-[#FFF7ED] p-4 text-left space-y-2">
                    <div className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] font-bold uppercase text-[#B45E07]">
                      <AlertTriangle className="h-3.5 w-3.5 text-[#EA8C1E]" />
                      Vazamento detectado
                    </div>
                    <p className="text-xs leading-relaxed text-[#0B1220]">
                      O vendedor jogou preço seco sem pergunta de fechamento. A conversa desceu na tela e ficou <strong>48h sem retorno</strong>.
                    </p>
                    <div className="pt-1 font-mono-tabular text-xs font-bold text-[#9A4E04]">
                      R$ 4.800 parados no funil
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'auditoria' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-left">
                  <div className="rounded-xl border border-rose-500/20 bg-rose-50/70 p-4">
                    <div className="font-mono-tabular text-[10px] font-bold uppercase text-rose-700">
                      Erro 01 · Tirador de Pedido
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#0B1220]">
                      Enviou valor sem explorar urgência nem ancorar diferenciais do seu Briefing.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EA8C1E]/25 bg-[#FFF7ED] p-4">
                    <div className="font-mono-tabular text-[10px] font-bold uppercase text-[#B45E07]">
                      Erro 02 · Sem 2º Contato
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#0B1220]">
                      Lead classificou como <strong>QUENTE</strong> (pediu agenda), mas ninguém retomou após 24h.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#0B1220]/12 bg-[#F7F6F2] p-4">
                    <div className="font-mono-tabular text-[10px] font-bold uppercase text-[#525B6C]">
                      Erro 03 · Gestor no Escuro
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-medium text-[#0B1220]">
                      Sem escuta passiva, o dono só vê que “anúncio não converteu” e queima verba de tráfego.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'fila' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 text-left">
                  <div className="flex-1 rounded-2xl border border-[#9A5518]/25 bg-gradient-to-b from-[#FFE9D6] via-[#FFD9B8] to-[#FFE9D6] p-4">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] font-bold uppercase text-[#7C2D12]">
                        <Sparkles className="h-3 w-3 text-[#EA8C1E]" />
                        Sugestão Ecnos · Tom da Sua Empresa
                      </span>
                      <span className="font-mono-tabular text-[10px] font-semibold text-[#0B7A54]">
                        wa.me/5562…
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#0B1220] leading-relaxed">
                      “Oi Marina! Vi que você mandou áudio pedindo detalhes do protocolo na terça e acabou ficando corrido. Quer que eu separe um horário de avaliação esta semana ou prefere retomar no início do mês?”
                    </p>
                  </div>

                  <div className="shrink-0 flex sm:flex-col justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyDemo()}
                      className={`pressable inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        copiedDemo
                          ? 'bg-[#0E9F6E] text-white'
                          : 'bg-[#0B1220] text-[#F7F6F2] hover:bg-[#172136]'
                      }`}
                    >
                      {copiedDemo ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 text-[#EA8C1E]" />}
                      <span>{copiedDemo ? 'Copiada!' : 'Copiar mensagem'}</span>
                    </button>
                    <span className="font-mono-tabular text-[10px] text-[#525B6C] text-center">
                      envio 100% humano
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
