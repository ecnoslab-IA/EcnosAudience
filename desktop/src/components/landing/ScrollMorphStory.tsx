import { useRef, useState } from 'react'
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react'
import { LivingArtifact } from './LivingArtifact'

interface ChapterContent {
  id: string
  code: string
  eyebrow: string
  title: string
  body: string
  bullets: string[]
  align: 'left' | 'right'
}

const CHAPTERS: ChapterContent[] = [
  {
    id: 'capitulo-01',
    code: '01',
    eyebrow: 'O Gargalo Real do WhatsApp',
    title: 'O lead pede orçamento às 14h. Às 17h já sumiu no meio de 40 chats.',
    body: 'Na correria do balcão ou da operação comercial, o vendedor responde uma dúvida rápida e pula para o próximo atendimento. Sem rotina de retomada, conversas de R$ 2.000 a R$ 30.000 esfriam silenciosamente.',
    bullets: [
      'Sem precisar que o vendedor preencha CRM manualmente',
      'Leitura fiel do contexto de texto, PDF de orçamento e áudio',
      'Identifica exatamente em qual minuto a conversa perdeu tração',
    ],
    align: 'left',
  },
  {
    id: 'capitulo-02',
    code: '02',
    eyebrow: 'Os 3 Vazamentos Invisíveis',
    title: 'Três falhas diárias que drenam seu investimento em tráfego pago.',
    body: 'Analisando operações comerciais de ticket alto, o dinheiro escapa quase sempre pelos mesmos três pontos — impossíveis de enxergar no olho nu.',
    bullets: [
      'Leads esquecidos: perguntam preço/agenda, não respondem e nunca recebem 2º toque.',
      'Atendimento "tirador de pedido": joga preço seco sem construir valor nem conduzir.',
      'Cegueira do dono: o empresário paga pelos anúncios sem auditar a qualidade do atendimento.',
    ],
    align: 'right',
  },
  {
    id: 'capitulo-03',
    code: '03',
    eyebrow: 'Escuta Passiva · Zero Risco',
    title: 'Blindagem de privacidade antes de salvar uma única palavra.',
    body: 'Diferente de bots invasivos, nossa coleta funciona exclusivamente em modo passivo de leitura. Grupos (@g.us), status e números pessoais da sua Blacklist são descartados no webhook antes mesmo de persistir texto ou baixar áudio.',
    bullets: [
      'Zero disparo automático: o WhatsApp da sua empresa continua 100% humano',
      'Áudios recebidos e enviados transcritos automaticamente uma única vez',
      'Isolamento estrito multi-tenant (client_id + RLS) e conformidade LGPD',
    ],
    align: 'left',
  },
  {
    id: 'capitulo-04',
    code: '04',
    eyebrow: 'Entregável Diário às 08h',
    title: 'Na mão da sua equipe: quem chamar, por quê e o que escrever.',
    body: 'Depois da auditoria noturna e revisão humana rápida, entregamos a Fila de Follow-up Pronta no canal dedicado da empresa. O vendedor só abre o link wa.me, copia a mensagem calibrada e envia manualmente.',
    bullets: [
      'Nome do contato + link direto wa.me para abrir a conversa na hora',
      'Temperatura real (Quente ou Morno) + resumo em 1 linha do histórico',
      'Copy no tom de voz da sua marca com abordagem consultiva (Chris Voss)',
    ],
    align: 'right',
  },
  {
    id: 'capitulo-05',
    code: '05',
    eyebrow: 'Controle de Disciplina · Segunda-feira',
    title: 'Não entregamos só a lista — auditamos se o time realmente enviou.',
    body: 'No ciclo seguinte, cruzamos automaticamente os leads indicados com as mensagens enviadas pelos vendedores. Toda segunda-feira você recebe o Boletim Executivo com taxa de execução, reengajamento e receita recuperada.',
    bullets: [
      'Taxa de Execução: prova objetiva de quantos follow-ups o time abordou',
      'Taxa de Reengajamento: quantos leads parados voltaram para a mesa',
      '2 exemplos reais comentados: 1 venda perdida e 1 atendimento modelo',
    ],
    align: 'left',
  },
]

export function ScrollMorphStory() {
  const storyRef = useRef<HTMLDivElement>(null)
  const mobileChaptersRef = useRef<HTMLDivElement>(null)
  const prefersReducedMotion = useReducedMotion()
  const [activeChapter, setActiveChapter] = useState(0)
  const [activeMobileChapter, setActiveMobileChapter] = useState(0)

  const { scrollYProgress } = useScroll({
    target: storyRef,
    offset: ['start start', 'end end'],
  })

  const { scrollYProgress: mobileScrollProgress } = useScroll({
    target: mobileChaptersRef,
    offset: ['start 320px', 'end end'],
  })

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.35,
  })

  const smoothMobileProgress = useSpring(mobileScrollProgress, {
    stiffness: 140,
    damping: 26,
    mass: 0.3,
  })

  useMotionValueEvent(scrollYProgress, 'change', latest => {
    const idx = Math.min(
      CHAPTERS.length - 1,
      Math.max(0, Math.round(latest * (CHAPTERS.length - 1))),
    )
    setActiveChapter(prev => (prev === idx ? prev : idx))
  })

  useMotionValueEvent(mobileScrollProgress, 'change', latest => {
    const idx = Math.min(
      CHAPTERS.length - 1,
      Math.max(0, Math.round(latest * (CHAPTERS.length - 1))),
    )
    setActiveMobileChapter(prev => (prev === idx ? prev : idx))
  })

  // Coreografia espacial Desktop com platôs de leitura: Direita -> Esquerda -> Direita -> Esquerda -> Direita
  const desktopInputRange = [0, 0.08, 0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 0.92, 1]
  const artifactX = useTransform(
    smoothProgress,
    desktopInputRange,
    prefersReducedMotion
      ? ['56%', '56%', '56%', '56%', '56%', '56%', '56%', '56%', '56%', '56%']
      : ['56%', '56%', '-56%', '-56%', '56%', '56%', '-56%', '-56%', '56%', '56%'],
  )
  const artifactY = useTransform(
    smoothProgress,
    desktopInputRange,
    prefersReducedMotion
      ? ['0px', '0px', '0px', '0px', '0px', '0px', '0px', '0px', '0px', '0px']
      : ['0px', '0px', '-10px', '-10px', '6px', '6px', '-8px', '-8px', '0px', '0px'],
  )
  const artifactScale = useTransform(
    smoothProgress,
    desktopInputRange,
    prefersReducedMotion
      ? [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      : [1, 1, 0.975, 0.975, 0.95, 0.95, 1.02, 1.02, 1, 1],
  )
  const artifactRotateY = useTransform(
    smoothProgress,
    desktopInputRange,
    prefersReducedMotion ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : [-4, -4, 5, 5, -4, -4, 4, 4, -2, -2],
  )
  const artifactRotateX = useTransform(
    smoothProgress,
    desktopInputRange,
    prefersReducedMotion ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : [2, 2, -2, -2, 2, 2, -1.5, -1.5, 1, 1],
  )

  const mobileScale = useTransform(
    smoothMobileProgress,
    [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
    prefersReducedMotion ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : [1, 0.97, 1, 0.97, 1, 0.97, 1, 0.97, 1],
  )

  return (
    <section id="jornada" ref={storyRef} className="relative bg-[#F7F6F2] scroll-mt-14">
      {/* ==================== DESKTOP (>= 1024px) ==================== */}
      <div className="hidden lg:block relative">
        {/* Palco sticky que acompanha os 5 capítulos */}
        <div className="pointer-events-none sticky top-0 z-20 h-screen w-full flex items-center">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-10">
            <div
              className="relative flex w-full items-center justify-center"
              style={{ perspective: '1200px' }}
            >
              <motion.div
                style={{
                  x: artifactX,
                  y: artifactY,
                  scale: artifactScale,
                  rotateY: artifactRotateY,
                  rotateX: artifactRotateX,
                  transformStyle: 'preserve-3d',
                }}
                className="pointer-events-auto w-[420px] xl:w-[460px]"
              >
                <LivingArtifact activeChapter={activeChapter} progress={smoothProgress} />
              </motion.div>

              {/* Trilho discreto de capítulos na borda direita */}
              <div
                aria-label="Progresso dos capítulos"
                className="pointer-events-auto absolute right-0 top-1/2 -translate-y-1/2 hidden xl:flex flex-col items-center gap-2.5"
              >
                {CHAPTERS.map((chap, idx) => {
                  const isActive = activeChapter === idx
                  return (
                    <a
                      key={chap.id}
                      href={`#${chap.id}`}
                      className={`font-mono-tabular text-[10px] transition-colors duration-200 ${
                        isActive
                          ? 'font-bold text-[#0B1220]'
                          : 'text-[#525B6C]/55 hover:text-[#0B1220]'
                      }`}
                    >
                      {chap.code}
                    </a>
                  )
                })}
                <div className="mt-1 h-16 w-[2px] overflow-hidden rounded-full bg-black/10">
                  <motion.div
                    className="h-full w-full origin-top bg-[#EA8C1E]"
                    style={{ scaleY: smoothProgress }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Camada editorial com os 5 capítulos */}
        <div className="relative z-10 -mt-[100vh] mx-auto max-w-7xl px-10">
          {CHAPTERS.map(chapter => {
            const alignRight = !prefersReducedMotion && chapter.align === 'right'

            return (
              <article
                key={chapter.id}
                id={chapter.id}
                className="min-h-[88vh] flex items-center py-20"
              >
                <div className={`w-[44%] ${alignRight ? 'ml-auto mr-6 xl:mr-10' : 'mr-auto'}`}>
                  <div className="inline-flex items-center gap-2 rounded-full border border-black/12 bg-white px-3 py-1 font-mono-tabular text-[11px] font-medium text-[#525B6C]">
                    <span className="font-bold text-[#EA8C1E]">{chapter.code}</span>
                    <span>·</span>
                    <span>{chapter.eyebrow}</span>
                  </div>

                  <h2 className="mt-5 text-3xl xl:text-[38px] font-bold tracking-[-0.025em] leading-[1.1] text-[#0B1220]">
                    {chapter.title}
                  </h2>

                  <p className="mt-4 text-base leading-relaxed text-[#525B6C]">{chapter.body}</p>

                  <ul className="mt-6 space-y-2.5 border-t border-black/10 pt-5">
                    {chapter.bullets.map(bullet => (
                      <li key={bullet} className="flex items-start gap-2.5 text-sm text-[#0B1220]">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EA8C1E]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* ==================== MOBILE (< 1024px) ==================== */}
      <div className="lg:hidden">
        <div className="sticky top-[52px] z-20 border-b border-black/10 bg-[#F7F6F2]/94 backdrop-blur-md px-4 sm:px-6 py-3">
          <motion.div style={{ scale: mobileScale }}>
            <LivingArtifact
              activeChapter={activeMobileChapter}
              compact
              progress={smoothMobileProgress}
            />
          </motion.div>
          <div className="mt-2 flex items-center justify-between px-1">
            <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#525B6C]">
              Role para transformar o fluxo
            </span>
            <div className="flex items-center gap-1.5">
              {CHAPTERS.map((chap, idx) => (
                <a
                  key={chap.id}
                  href={`#mobile-${chap.id}`}
                  className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded transition-colors duration-200 ${
                    activeMobileChapter === idx
                      ? 'bg-[#0B1220] text-[#F7F6F2] font-semibold'
                      : 'text-[#525B6C] hover:text-[#0B1220]'
                  }`}
                >
                  {chap.code}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div ref={mobileChaptersRef} className="px-4 sm:px-6 divide-y divide-black/10">
          {CHAPTERS.map(chapter => (
            <article
              key={chapter.id}
              id={`mobile-${chapter.id}`}
              className="py-14 sm:py-16 scroll-mt-[310px]"
            >
              <div className="inline-flex items-center gap-2 font-mono-tabular text-[11px] font-medium text-[#525B6C]">
                <span className="font-bold text-[#EA8C1E]">{chapter.code}</span>
                <span>·</span>
                <span>{chapter.eyebrow}</span>
              </div>

              <h2 className="mt-3 text-xl sm:text-2xl font-bold tracking-[-0.02em] leading-[1.15] text-[#0B1220]">
                {chapter.title}
              </h2>

              <p className="mt-2.5 text-sm leading-relaxed text-[#525B6C]">{chapter.body}</p>

              <ul className="mt-4 space-y-2">
                {chapter.bullets.map(bullet => (
                  <li key={bullet} className="flex items-start gap-2 text-xs sm:text-sm text-[#0B1220]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EA8C1E]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
