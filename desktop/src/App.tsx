import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Building2,
  FileBarChart2,
  LayoutDashboard,
  ListChecks,
  LogOut,
  QrCode,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import ecnosIcon from './assets/ecnos-icone.png'
import { supabase } from './lib/supabase'
import type { ClientRecord, ClientUserMembership, UpdateStatus } from './lib/types'
import { LandingPage } from './components/landing/LandingPage'
import { LoginView } from './components/LoginView'
import { DashboardTab } from './components/DashboardTab'
import { AuditsTab } from './components/AuditsTab'
import { FollowupTab } from './components/FollowupTab'
import { BriefingLgpdTab } from './components/BriefingLgpdTab'
import { WhatsAppQrTab } from './components/WhatsAppQrTab'

type TabId = 'dashboard' | 'audits' | 'followup' | 'briefing' | 'whatsapp'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  )
  const [memberships, setMemberships] = useState<ClientUserMembership[]>([])
  const [clients, setClients] = useState<ClientRecord[]>([])
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabId>('dashboard')
  const [loadingWorkspace, setLoadingWorkspace] = useState(false)
  const [pdfToast, setPdfToast] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState<string>('1.0.4')
  const [updateState, setUpdateState] = useState<UpdateStatus>({ status: 'idle' })
  const [manualCheckHint, setManualCheckHint] = useState<string | null>(null)

  useEffect(() => {
    if (!window.ecnosDesktop) return
    void window.ecnosDesktop.getAppVersion().then(v => {
      if (v) setAppVersion(v)
    })
    const unsubscribe = window.ecnosDesktop.onUpdateStatus(state => {
      setUpdateState(state)
      if (state.status === 'not-available') {
        setManualCheckHint('Já está na versão mais recente.')
        setTimeout(() => setManualCheckHint(null), 4000)
      } else if (state.status === 'error') {
        setManualCheckHint(state.message ?? 'Não foi possível checar atualizações.')
        setTimeout(() => setManualCheckHint(null), 5000)
      }
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, newSession) => {
      setSession(newSession)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  async function loadWorkspace() {
    if (!session?.user) return
    setLoadingWorkspace(true)
    const [memRes, clientsRes] = await Promise.all([
      supabase
        .from('client_users')
        .select('id,user_id,client_id,role,full_name')
        .eq('user_id', session.user.id),
      supabase
        .from('clients')
        .select(
          'id,name,slug,status,ticket_medio_cents,whatsapp_group_entrega,briefing,lgpd_retention_days,lgpd_dpo_contact,lgpd_dpa_accepted_at,created_at',
        )
        .order('name', { ascending: true }),
    ])

    const memList = (memRes.data ?? []) as ClientUserMembership[]
    const clientList = (clientsRes.data ?? []) as ClientRecord[]
    setMemberships(memList)
    setClients(clientList)
    setSelectedClientId(prev =>
      prev && clientList.some(c => c.id === prev) ? prev : clientList[0]?.id ?? null,
    )
    setLoadingWorkspace(false)
  }

  const isElectron = typeof window !== 'undefined' && Boolean(window.ecnosDesktop)

  function navigate(to: string) {
    if (typeof window === 'undefined') return
    if (window.location.pathname !== to) {
      window.history.pushState(null, '', to)
    }
    setPathname(to)
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onPopState = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (session?.user) {
      if (typeof window !== 'undefined' && window.location.pathname === '/login') {
        window.history.replaceState(null, '', '/')
        setPathname('/')
      }
      void loadWorkspace()
    } else {
      setMemberships([])
      setClients([])
      setSelectedClientId(null)
    }
  }, [session?.user?.id])

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-sm text-[#525B6C]">
        Inicializando EcnosAudience...
      </div>
    )
  }

  if (!session) {
    if (isElectron || pathname === '/login') {
      return <LoginView onBackToLanding={isElectron ? undefined : () => navigate('/')} />
    }
    return <LandingPage onGoToLogin={() => navigate('/login')} />
  }

  const isAdmin = memberships.some(m => m.role === 'admin')
  const activeClient = clients.find(c => c.id === selectedClientId) ?? clients[0] ?? null

  async function handleExportPdf(suggestedName: string) {
    setPdfToast(null)
    if (window.ecnosDesktop) {
      const res = await window.ecnosDesktop.exportPdf(suggestedName)
      if (res.ok && res.filePath) {
        setPdfToast(`PDF salvo em: ${res.filePath}`)
        setTimeout(() => setPdfToast(null), 5000)
      }
    } else {
      window.print()
    }
  }

  async function handleCheckUpdates() {
    if (!window.ecnosDesktop) return
    setManualCheckHint(null)
    const res = await window.ecnosDesktop.checkForUpdates()
    if (!res.ok && res.error) {
      setManualCheckHint(res.error)
      setTimeout(() => setManualCheckHint(null), 4000)
    }
  }

  const navItems: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'audits', label: 'Auditorias & PDF', icon: FileBarChart2 },
    { id: 'followup', label: 'Fila de Follow-up', icon: ListChecks },
    { id: 'briefing', label: 'Briefing & LGPD', icon: SlidersHorizontal },
    { id: 'whatsapp', label: 'Conexão QR Code', icon: QrCode },
  ]

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar fixa (oculta ao exportar PDF) */}
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between no-print">
        <div>
          <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
            <img
              src={ecnosIcon}
              alt="Ecnos"
              className="h-9 w-9 rounded-xl object-contain bg-slate-900 p-1 shrink-0"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900">EcnosAudience</div>
              <div className="text-[11px] text-slate-500">
                {isAdmin ? 'Perfil Admin (Multi-Tenant)' : 'Portal do Cliente'}
              </div>
            </div>
          </div>

          {/* Seletor de Cliente (se houver mais de 1 ou Admin) */}
          {clients.length > 0 && (
            <div className="px-4 py-3 border-b border-slate-100">
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1.5">
                <Building2 className="w-3.5 h-3.5" /> Empresa ativa
              </label>
              <select
                value={activeClient?.id ?? ''}
                onChange={e => setSelectedClientId(e.target.value)}
                disabled={clients.length === 1 && !isAdmin}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Navegação 5 abas */}
          <nav className="p-3 space-y-1">
            {navItems.map(item => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-700">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>RLS · LGPD · Passivo</span>
            </span>
            <span className="text-slate-400 font-mono">v{appVersion}</span>
          </div>
          {window.ecnosDesktop && (
            <button
              type="button"
              disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
              onClick={() => void handleCheckUpdates()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${updateState.status === 'checking' ? 'animate-spin' : ''}`} />
              {updateState.status === 'checking'
                ? 'Verificando...'
                : updateState.status === 'downloading'
                  ? `Baixando ${updateState.percent ?? 0}%`
                  : 'Verificar atualizações'}
            </button>
          )}
          {manualCheckHint && (
            <div className="text-[11px] text-slate-500 leading-tight">{manualCheckHint}</div>
          )}
          <div className="text-xs text-slate-500 truncate" title={session.user.email ?? ''}>
            {session.user.email}
          </div>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sair
          </button>
        </div>
      </aside>

      {/* Área principal */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        {(updateState.status === 'available' || updateState.status === 'downloading') && (
          <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-blue-900 no-print">
            <span className="font-medium">
              Nova versão {updateState.version ? `v${updateState.version} ` : ''}encontrada — baixando atualização em segundo plano
              {typeof updateState.percent === 'number' ? ` (${updateState.percent}%)` : '...'}
            </span>
          </div>
        )}

        {updateState.status === 'downloaded' && (
          <div className="mb-4 rounded-xl bg-emerald-600 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm no-print">
            <span className="font-medium">
              Atualização {updateState.version ? `v${updateState.version} ` : ''}baixada e pronta para instalar!
            </span>
            <button
              type="button"
              onClick={() => void window.ecnosDesktop?.restartToUpdate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white text-emerald-800 px-3.5 py-1.5 text-xs font-semibold hover:bg-emerald-50 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Reiniciar para atualizar
            </button>
          </div>
        )}

        {pdfToast && (
          <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 no-print">
            {pdfToast}
          </div>
        )}

        {loadingWorkspace ? (
          <div className="py-16 text-center text-sm text-slate-400">Carregando dados da empresa...</div>
        ) : !activeClient ? (
          <div className="max-w-lg mx-auto mt-16 rounded-xl border border-amber-200 bg-amber-50 p-6 text-center space-y-2">
            <h2 className="text-sm font-semibold text-amber-900">Conta sem empresa vinculada</h2>
            <p className="text-xs text-amber-800">
              Seu usuário ({session.user.email}) ainda não foi vinculado a um cliente na tabela{' '}
              <code>client_users</code>. Solicite ao administrador da EcnosAudience a vinculação do seu acesso.
            </p>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardTab
                client={activeClient}
                userId={session.user.id}
                onExportPdf={handleExportPdf}
                onNavigateTab={setActiveTab}
              />
            )}
            {activeTab === 'audits' && (
              <AuditsTab
                client={activeClient}
                userId={session.user.id}
                onExportPdf={handleExportPdf}
              />
            )}
            {activeTab === 'followup' && <FollowupTab client={activeClient} />}
            {activeTab === 'briefing' && (
              <BriefingLgpdTab
                client={activeClient}
                userId={session.user.id}
                onClientUpdated={loadWorkspace}
              />
            )}
            {activeTab === 'whatsapp' && <WhatsAppQrTab client={activeClient} />}
          </div>
        )}
      </main>
    </div>
  )
}
