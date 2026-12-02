import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion, type MotionValue } from 'motion/react'
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  Copy,
  FileAudio,
  Lock,
  MessageSquareText,
  Mic,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'

interface LivingArtifactProps {
  activeChapter: number
  progress: MotionValue<number>
  compact?: boolean
}

const STAGE_META = [
  {
    code: '01',
    filename: 'conversa-perdida.wa',
    shortTag: 'WHATSAPP',
    pill: '48h sem retorno',
    shortPill: '48h parado',
    dark: false,
    accent: 'amber',
  },
  {
    code: '02',
    filename: 'raiox-vazamentos.audit',
    shortTag: 'RAIO-X',
    pill: '3 vazamentos ativos',
    shortPill: '3 falhas',
    dark: false,
    accent: 'rose',
  },
  {
    code: '03',
    filename: 'motor-passivo-lgpd.sys',
    shortTag: 'LGPD · PASSIVO',
    pill: '0 disparos automáticos',
    shortPill: '0 disparos',
    dark: true,
    accent: 'emerald',
  },
  {
    code: '04',
    filename: 'fila-followup-08h.md',
    shortTag: 'FILA 08H',
    pill: 'Temperatura: QUENTE',
    shortPill: 'QUENTE',
    dark: false,
    accent: 'amber',
  },
  {
    code: '05',
    filename: 'boletim-executivo.pdf',
    shortTag: 'BOLETIM',
    pill: 'Controle de disciplina',
    shortPill: '73% exec.',
    dark: false,
    accent: 'emerald',
  },
] as const

const FOLLOWUP_COPY =
  'Oi Marina, tudo bem? Como você me pediu os detalhes da harmonização na terça e acabou ficando corrido por aí, queria só saber se faz sentido a gente reservar sua avaliação esta semana ou se prefere deixar para o mês que vem.'

export function LivingArtifact({ activeChapter, progress, compact = false }: LivingArtifactProps) {
  const prefersReducedMotion = useReducedMotion()
  const [copied, setCopied] = useState(false)
  const chapter = Math.min(Math.max(activeChapter, 0), STAGE_META.length - 1)
  const meta = STAGE_META[chapter]
  const isDark = meta.dark

  async function handleCopyMessage() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(FOLLOWUP_COPY)
      } else {
        const el = document.createElement('textarea')
        el.value = FOLLOWUP_COPY
        el.style.position = 'fixed'
        el.style.opacity = '0'
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        document.body.removeChild(el)
      }
    } catch {
      // fallback visual
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2200)
  }

  const pillClass = isDark
    ? 'bg-[#0E9F6E]/18 text-[#4ADE80] border-[#0E9F6E]/35'
    : meta.accent === 'rose'
      ? 'bg-rose-500/10 text-rose-700 border-rose-500/25'
      : meta.accent === 'emerald'
        ? 'bg-[#0E9F6E]/10 text-[#0B7A54] border-[#0E9F6E]/25'
        : 'bg-[#EA8C1E]/14 text-[#B45E07] border-[#EA8C1E]/35'

  const stageTransition = prefersReducedMotion
    ? { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const }
    : { duration: 0.32, ease: [0.23, 1, 0.32, 1] as const }

  return (
    <div
      className={`relative w-full overflow-hidden transition-[background-color,border-color,color] duration-300 ease-[cubic-bezier(0.77,0,0.175,1)] ${
        isDark ? 'os-win-dark text-[#F7F6F2]' : 'os-win text-[#0B1220]'
      }`}
    >
      {/* Barra de título macOS metálica persistente */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-3.5 sm:px-4 ${
          compact ? 'py-2' : 'py-3'
        } transition-colors duration-300 ${
          isDark ? 'border-white/10' : 'border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] border border-black/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] border border-black/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] border border-black/15" />
          </div>
          <span
            className={`font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
              isDark ? 'bg-white/10 text-[#EA8C1E]' : 'bg-[#0B1220] text-[#F7F6F2]'
            }`}
          >
            {meta.code}
          </span>
          <span
            className={`font-mono-tabular text-[11px] font-medium tracking-tight truncate ${
              isDark ? 'text-slate-300' : 'text-[#525B6C]'
            }`}
          >
            {compact ? meta.shortTag : meta.filename}
          </span>
        </div>

        <span
          className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[10px] font-medium whitespace-nowrap transition-colors duration-200 ${pillClass}`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isDark
                ? 'bg-[#4ADE80]'
                : meta.accent === 'rose'
                  ? 'bg-rose-600'
                  : meta.accent === 'emerald'
                    ? 'bg-[#0E9F6E]'
                    : 'bg-[#EA8C1E]'
            }`}
          />
          {compact ? meta.shortPill : meta.pill}
        </span>
      </div>

      {/* Palco interno */}
      <div
        className={`relative ${
          isDark ? 'bg-[#0B1220]' : 'bg-white'
        } ${compact ? 'h-[184px] px-4 py-3' : 'h-[316px] p-5 sm:p-6'}`}
      >
        {/* ESTADO 0 — Conversa de WhatsApp esfriando */}
        <motion.div
          initial={false}
          animate={{
            opacity: chapter === 0 ? 1 : 0,
            y: chapter === 0 || prefersReducedMotion ? 0 : chapter > 0 ? -10 : 10,
            scale: chapter === 0 || prefersReducedMotion ? 1 : 0.97,
            filter: chapter === 0 || prefersReducedMotion ? 'blur(0px)' : 'blur(2px)',
          }}
          transition={stageTransition}
          style={{ pointerEvents: chapter === 0 ? 'auto' : 'none' }}
          className={`absolute inset-0 ${compact ? 'px-4 py-3' : 'p-5 sm:p-6'} flex flex-col justify-between`}
          aria-hidden={chapter !== 0}
        >
          <div className="flex items-center justify-between text-xs">
            <div>
              <div className="font-semibold text-[#0B1220]">Marina Albuquerque</div>
              <div className="font-mono-tabular text-[11px] text-[#525B6C]">
                Lead Inbound · Ticket Alto
              </div>
            </div>
            <span className="font-mono-tabular text-[11px] text-[#525B6C]">Ter · 14:18</span>
          </div>

          <div className={`space-y-2 ${compact ? 'my-1' : 'my-3'}`}>
            <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-[#221898]/20 bg-gradient-to-b from-[#EDF4FF] to-[#D6E7FF] px-3 py-2">
              <div className="flex items-center gap-2 text-xs text-[#0B1220]">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0E9F6E]/15 text-[#0E9F6E]">
                  <Mic className="h-3 w-3" />
                </span>
                <span className="font-mono-tabular text-[11px] font-medium whitespace-nowrap shrink-0">
                  Áudio 0:42
                </span>
                {!compact && (
                  <span className="text-[11px] text-[#1E3A8A] truncate">
                    “Quero saber valor e se tem agenda esta semana…”
                  </span>
                )}
              </div>
            </div>

            <div className="ml-auto max-w-[84%] rounded-2xl rounded-tr-sm bg-[#0B1220] px-3 py-2 text-xs text-[#F7F6F2]">
              <p className={compact ? 'line-clamp-1' : ''}>
                Oi Marina! O pacote completo fica R$ 4.800 em até 6x. Qualquer coisa me chama.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EA8C1E]/35 bg-[#FFF7ED] px-3 py-1.5 sm:py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#9A4E04] truncate">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EA8C1E]" />
              <span>
                {compact ? 'Silêncio 48h · esfriando' : 'Silêncio há 48h — conversa desceu na tela'}
              </span>
            </span>
            <span className="font-mono-tabular font-semibold text-[#9A4E04] whitespace-nowrap shrink-0">
              R$ 4.800
            </span>
          </div>
        </motion.div>

        {/* ESTADO 1 — Raio-X dos 3 Vazamentos */}
        <motion.div
          initial={false}
          animate={{
            opacity: chapter === 1 ? 1 : 0,
            y: chapter === 1 || prefersReducedMotion ? 0 : chapter > 1 ? -10 : 10,
            scale: chapter === 1 || prefersReducedMotion ? 1 : 0.97,
            filter: chapter === 1 || prefersReducedMotion ? 'blur(0px)' : 'blur(2px)',
          }}
          transition={stageTransition}
          style={{ pointerEvents: chapter === 1 ? 'auto' : 'none' }}
          className={`absolute inset-0 ${compact ? 'px-4 py-3' : 'p-5 sm:p-6'} flex flex-col justify-between`}
          aria-hidden={chapter !== 1}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Auditoria do atendimento · 3 falhas
            </span>
            <span className="font-mono-tabular text-[11px] font-semibold text-[#0B1220]">
              -R$ 4.800 parados
            </span>
          </div>

          <div className={compact ? 'grid grid-cols-3 gap-2 my-auto' : 'space-y-2.5 my-auto'}>
            <div className="rounded-xl border border-rose-500/20 bg-rose-50/75 px-3 py-2">
              <div className="font-mono-tabular text-[10px] font-semibold text-rose-700">
                01 · ESQUECIMENTO
              </div>
              <div className="text-xs font-medium text-[#0B1220] mt-0.5">
                {compact ? 'Sem retorno 48h' : 'Lead pediu agenda e ficou sem 2º contato'}
              </div>
            </div>
            <div className="rounded-xl border border-[#EA8C1E]/25 bg-[#FFF7ED] px-3 py-2">
              <div className="font-mono-tabular text-[10px] font-semibold text-[#B45E07]">
                02 · PREÇO SECO
              </div>
              <div className="text-xs font-medium text-[#0B1220] mt-0.5">
                {compact ? 'Sem ancoragem' : 'Enviou R$ 4.800 sem valor ou próxima pergunta'}
              </div>
            </div>
            <div className="rounded-xl border border-[#0B1220]/12 bg-[#F7F6F2] px-3 py-2">
              <div className="font-mono-tabular text-[10px] font-semibold text-[#525B6C]">
                03 · CEGUEIRA
              </div>
              <div className="text-xs font-medium text-[#0B1220] mt-0.5">
                {compact ? 'Dono não vê' : 'Gestor não sabe quantos leads morreram na semana'}
              </div>
            </div>
          </div>

          {!compact && (
            <div className="flex items-center justify-between border-t border-black/8 pt-2.5 text-[11px] text-[#525B6C]">
              <span>Análise automática sobre textos e áudios</span>
              <span className="font-mono-tabular font-semibold text-[#0B1220]">100% evidência real</span>
            </div>
          )}
        </motion.div>

        {/* ESTADO 2 — Motor 100% Passivo & Blindagem LGPD (Obsidian) */}
        <motion.div
          initial={false}
          animate={{
            opacity: chapter === 2 ? 1 : 0,
            y: chapter === 2 || prefersReducedMotion ? 0 : chapter > 2 ? -10 : 10,
            scale: chapter === 2 || prefersReducedMotion ? 1 : 0.97,
            filter: chapter === 2 || prefersReducedMotion ? 'blur(0px)' : 'blur(2px)',
          }}
          transition={stageTransition}
          style={{ pointerEvents: chapter === 2 ? 'auto' : 'none' }}
          className={`absolute inset-0 ${compact ? 'px-4 py-3' : 'p-5 sm:p-6'} flex flex-col justify-between text-[#F7F6F2]`}
          aria-hidden={chapter !== 2}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F7F6F2]">
              <ShieldCheck className="h-4 w-4 text-[#4ADE80]" />
              Escuta Passiva &amp; Blacklist
            </span>
            <span className="font-mono-tabular text-[11px] text-[#EA8C1E]">client_id isolado</span>
          </div>

          <div className={compact ? 'grid grid-cols-2 gap-2 my-auto' : 'space-y-2 my-auto'}>
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs text-slate-200">
                <Ban className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                {compact ? 'Blacklist antes de gravar' : 'Grupos (@g.us) e contatos pessoais'}
              </span>
              {!compact && (
                <span className="font-mono-tabular text-[10px] uppercase text-rose-300">
                  Descartado
                </span>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs text-slate-200">
                <FileAudio className="h-3.5 w-3.5 text-[#EA8C1E] shrink-0" />
                {compact ? 'Áudio transcrito' : 'Áudios de entrada e saída transcritos'}
              </span>
              {!compact && (
                <span className="font-mono-tabular text-[10px] uppercase text-[#EA8C1E]">
                  1x único
                </span>
              )}
            </div>

            {!compact && (
              <div className="flex items-center justify-between rounded-xl border border-[#0E9F6E]/35 bg-[#0E9F6E]/12 px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs text-emerald-100">
                  <Lock className="h-3.5 w-3.5 text-[#4ADE80] shrink-0" />
                  Modo somente leitura (sem robô de resposta)
                </span>
                <span className="font-mono-tabular text-[10px] font-semibold uppercase text-[#4ADE80]">
                  0 disparos
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-white/10 pt-2">
            <span>RLS multi-tenant · LGPD</span>
            <span className="font-mono-tabular text-[#4ADE80]">Zero risco de banimento</span>
          </div>
        </motion.div>

        {/* ESTADO 3 — Fila de Follow-up Pronta + Botão Copiar Interativo */}
        <motion.div
          initial={false}
          animate={{
            opacity: chapter === 3 ? 1 : 0,
            y: chapter === 3 || prefersReducedMotion ? 0 : chapter > 3 ? -10 : 10,
            scale: chapter === 3 || prefersReducedMotion ? 1 : 0.97,
            filter: chapter === 3 || prefersReducedMotion ? 'blur(0px)' : 'blur(2px)',
          }}
          transition={stageTransition}
          style={{ pointerEvents: chapter === 3 ? 'auto' : 'none' }}
          className={`absolute inset-0 ${compact ? 'px-4 py-3' : 'p-5 sm:p-6'} flex flex-col justify-between`}
          aria-hidden={chapter !== 3}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-[#EA8C1E]/18 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#B45E07]">
                QUENTE
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                Marina Albuquerque
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-medium text-[#0B7A54] shrink-0">
              wa.me/5562…
              <ArrowUpRight className="h-3 w-3" />
            </span>
          </div>

          {!compact && (
            <p className="text-[11px] text-[#525B6C]">
              Contexto: pediu valor por áudio, recebeu preço seco e esfriou há 48h.
            </p>
          )}

          <div
            className={`rounded-2xl border border-[#9A5518]/25 bg-gradient-to-b from-[#FFE9D6] via-[#FFDFC2] to-[#FFE9D6] ${
              compact ? 'px-3 py-2' : 'p-3.5'
            }`}
          >
            <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] uppercase tracking-wider text-[#7C2D12] mb-1">
              <MessageSquareText className="h-3 w-3 text-[#EA8C1E]" />
              Mensagem calibrada no seu tom de voz
            </div>
            <p className={`text-xs leading-relaxed text-[#0B1220] ${compact ? 'line-clamp-2' : ''}`}>
              “{FOLLOWUP_COPY}”
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#525B6C]">
              Envio manual pelo seu vendedor
            </span>
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className={`pressable shrink-0 whitespace-nowrap inline-flex items-center justify-center rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                copied
                  ? 'bg-[#0E9F6E] text-white'
                  : 'bg-[#0B1220] text-[#F7F6F2] hover:bg-[#172136]'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="copied"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, filter: 'blur(2px)', scale: 0.96 }
                    }
                    animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, filter: 'blur(2px)', scale: 0.96 }
                    }
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Copiada</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, filter: 'blur(2px)', scale: 0.96 }
                    }
                    animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, filter: 'blur(2px)', scale: 0.96 }
                    }
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#EA8C1E]" />
                    <span>Copiar mensagem</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </motion.div>

        {/* ESTADO 4 — Boletim Semanal & Controle de Disciplina */}
        <motion.div
          initial={false}
          animate={{
            opacity: chapter === 4 ? 1 : 0,
            y: chapter === 4 || prefersReducedMotion ? 0 : 10,
            scale: chapter === 4 || prefersReducedMotion ? 1 : 0.97,
            filter: chapter === 4 || prefersReducedMotion ? 'blur(0px)' : 'blur(2px)',
          }}
          transition={stageTransition}
          style={{ pointerEvents: chapter === 4 ? 'auto' : 'none' }}
          className={`absolute inset-0 ${compact ? 'px-4 py-3' : 'p-5 sm:p-6'} flex flex-col justify-between`}
          aria-hidden={chapter !== 4}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1220]">
              <TrendingUp className="h-4 w-4 text-[#0E9F6E]" />
              Boletim Executivo · Segunda-feira
            </span>
            <span className="font-mono-tabular text-[11px] text-[#525B6C]">Ciclo semanal</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-black/10 bg-[#F5F5F5] p-2.5 sm:p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#525B6C]">
                Taxa de Execução
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono-tabular text-lg sm:text-xl font-bold text-[#0B1220]">
                  73%
                </span>
                <span className="font-mono-tabular text-[11px] text-[#525B6C]">11 de 15</span>
              </div>
              {!compact && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                  <div
                    className="h-full origin-left rounded-full bg-[#0B1220]"
                    style={{ transform: 'scaleX(0.73)' }}
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#0E9F6E]/25 bg-[#0E9F6E]/10 p-2.5 sm:p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#0B7A54]">
                Receita Recuperada
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono-tabular text-lg sm:text-xl font-bold text-[#0B7A54]">
                  R$ 24.600
                </span>
              </div>
              {!compact && (
                <div className="mt-1.5 font-mono-tabular text-[11px] text-[#0B7A54]">
                  45% de reengajamento
                </div>
              )}
            </div>
          </div>

          {!compact && (
            <div className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[#525B6C]">
                Cruzamento automático <code className="font-mono-tabular text-[#0B1220]">from_me = true</code>
              </span>
              <span className="font-mono-tabular font-semibold text-[#0B1220]">
                5 vendas retomadas
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-[#525B6C] border-t border-black/8 pt-2">
            <span>Auditoria de disciplina em tempo real</span>
            <span className="font-mono-tabular font-semibold text-[#0B7A54]">ROI comprovado</span>
          </div>
        </motion.div>
      </div>

      {/* Barra contínua de progresso ligada ao scroll (scaleX GPU-only) */}
      <div className={`h-1 w-full ${isDark ? 'bg-white/10' : 'bg-black/[0.07]'}`}>
        <motion.div
          className="h-full w-full origin-left bg-[#EA8C1E]"
          style={{ scaleX: progress }}
        />
      </div>
    </div>
  )
}
