import { useEffect, useState, type FormEvent } from 'react'
import { Plus, QrCode, RefreshCw, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatDateTimeBr } from '../lib/format'
import type { ClientRecord, SafeInstanceRecord } from '../lib/types'

type Props = {
  client: ClientRecord
}

type QrResponse = {
  ok?: boolean
  error?: string
  connected?: boolean
  state?: string
  instanceName?: string
  qrBase64?: string | null
  pairingCode?: string | null
}

export function WhatsAppQrTab({ client }: Props) {
  const [instances, setInstances] = useState<SafeInstanceRecord[]>([])
  const [newName, setNewName] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [qrData, setQrData] = useState<{ instanceName: string; qrBase64: string | null; pairingCode: string | null; state: string } | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  async function loadInstances() {
    setLoading(true)
    const { data } = await supabase
      .from('whatsapp_instances')
      .select('id,client_id,instance_name,connection_status,last_seen_at,created_at')
      .eq('client_id', client.id)
      .order('created_at', { ascending: false })
    setInstances((data ?? []) as SafeInstanceRecord[])
    setLoading(false)
  }

  useEffect(() => {
    setQrData(null)
    setMessage(null)
    void loadInstances()
  }, [client.id])

  // Atualiza automaticamente a cada 6s enquanto o QR Code está exibido para detectar conexão imediata
  useEffect(() => {
    if (!qrData) return
    const timer = setInterval(() => {
      void supabase.functions
        .invoke('evolution-qr', {
          body: { clientId: client.id, action: 'status', instanceName: qrData.instanceName },
        })
        .then(async ({ data }) => {
          const parsed = data as QrResponse | null
          if (parsed?.connected) {
            setQrData(null)
            setMessage({ type: 'ok', text: `Instância "${qrData.instanceName}" conectada com sucesso!` })
            await loadInstances()
          }
        })
    }, 6000)

    return () => clearInterval(timer)
  }, [client.id, qrData?.instanceName])

  async function invokeEvolutionQr(payload: {
    action: 'status' | 'connect' | 'create'
    instanceName?: string
  }): Promise<QrResponse | null> {
    setMessage(null)
    const { data, error } = await supabase.functions.invoke('evolution-qr', {
      body: { clientId: client.id, ...payload },
    })

    if (error) {
      setMessage({
        type: 'error',
        text: `Erro ao chamar Edge Function evolution-qr: ${error.message}. Verifique se EVOLUTION_BASE_URL e EVOLUTION_API_KEY estão nos Secrets do Supabase.`,
      })
      return null
    }

    const parsed = data as QrResponse
    if (parsed?.error) {
      setMessage({ type: 'error', text: parsed.error })
      return null
    }
    return parsed
  }

  async function handleCheckStatus(instanceName: string) {
    setBusyAction(`status:${instanceName}`)
    const res = await invokeEvolutionQr({ action: 'status', instanceName })
    setBusyAction(null)
    if (!res) return
    if (res.connected) {
      setQrData(null)
      setMessage({ type: 'ok', text: `Instância "${instanceName}" conectada (open)!` })
    } else {
      setMessage({ type: 'ok', text: `Status atual de "${instanceName}": ${res.state ?? 'desconhecido'}.` })
    }
    await loadInstances()
  }

  async function handleConnectQr(instanceName: string) {
    setBusyAction(`connect:${instanceName}`)
    const res = await invokeEvolutionQr({ action: 'connect', instanceName })
    setBusyAction(null)
    if (!res) return
    if (res.connected) {
      setQrData(null)
      setMessage({ type: 'ok', text: `Instância "${instanceName}" já está conectada!` })
    } else {
      setQrData({
        instanceName,
        qrBase64: res.qrBase64 ?? null,
        pairingCode: res.pairingCode ?? null,
        state: res.state ?? 'connecting',
      })
      if (!res.qrBase64) {
        setMessage({ type: 'error', text: 'A Evolution não retornou imagem de QR Code. Tente novamente em alguns segundos.' })
      }
    }
    await loadInstances()
  }

  async function handleCreateInstance(e: FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    setBusyAction('create')
    const res = await invokeEvolutionQr({ action: 'create', instanceName: newName.trim() })
    setBusyAction(null)
    if (!res) return
    const createdName = (res as unknown as { instance?: { instance_name?: string } }).instance?.instance_name ?? newName.trim()
    setNewName('')
    setQrData({
      instanceName: createdName,
      qrBase64: res.qrBase64 ?? null,
      pairingCode: res.pairingCode ?? null,
      state: res.state ?? 'connecting',
    })
    setMessage({
      type: 'ok',
      text: `Instância "${createdName}" criada em modo passivo! Escaneie o QR Code abaixo no WhatsApp comercial.`,
    })
    await loadInstances()
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Conexão WhatsApp via QR Code</h2>
        <p className="text-sm text-slate-500">
          Vincule ou reconecte instâncias da Evolution API diretamente pelo app em modo 100% passivo.
        </p>
      </div>

      {/* Aviso de segurança */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-start gap-3 text-xs text-emerald-900">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <strong>Segurança Multi-Tenant:</strong> sua chave da Evolution API fica protegida exclusivamente nos{' '}
          <em>Secrets</em> do servidor Supabase (nunca dentro do arquivo <code>.exe</code>). Cada conexão é validada
          pelo seu login e auditada na trilha LGPD.
        </div>
      </div>

      {/* Criar nova instância */}
      <form onSubmit={handleCreateInstance} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Vincular nova instância WhatsApp</h3>
        <p className="text-xs text-slate-500">
          O nome será prefixado automaticamente com <code>{client.slug}-</code> para isolamento entre empresas.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            value={newName}
            onChange={e => setNewName(e.target.value)}
            placeholder="Ex: comercial-1 ou recepcao"
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <button
            type="submit"
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {busyAction === 'create' ? 'Criando e gerando QR...' : 'Criar Instância & Gerar QR'}
          </button>
        </div>
      </form>

      {message && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* QR Code ativo */}
      {qrData && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col md:flex-row items-center gap-6">
          <div className="shrink-0">
            {qrData.qrBase64 ? (
              <img
                src={qrData.qrBase64}
                alt={`QR Code WhatsApp ${qrData.instanceName}`}
                className="w-56 h-56 rounded-xl border border-slate-200 p-2 bg-white"
              />
            ) : (
              <div className="w-56 h-56 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                QR Code indisponível
              </div>
            )}
          </div>
          <div className="space-y-3 text-xs text-slate-600">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <Smartphone className="w-4 h-4" />
              Escaneie no WhatsApp — Instância: {qrData.instanceName}
            </div>
            <ol className="list-decimal list-inside space-y-1">
              <li>Abra o WhatsApp comercial no celular.</li>
              <li>Vá em <strong>Dispositivos conectados → Conectar dispositivo</strong>.</li>
              <li>Aponte a câmera para o QR Code ao lado.</li>
              <li>Após conectar, clique em <strong>Verificar conexão</strong> abaixo.</li>
            </ol>
            {qrData.pairingCode && (
              <div className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-slate-900">
                Código de pareamento: <strong>{qrData.pairingCode}</strong>
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCheckStatus(qrData.instanceName)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Verificar conexão agora
              </button>
              <button
                type="button"
                onClick={() => void handleConnectQr(qrData.instanceName)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" /> Atualizar QR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de instâncias do cliente */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Instâncias vinculadas ({instances.length})</h3>
        </div>
        {loading ? (
          <div className="p-6 text-xs text-slate-400">Carregando instâncias...</div>
        ) : instances.length === 0 ? (
          <div className="p-6 text-xs text-slate-400">Nenhuma instância vinculada para este cliente.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {instances.map(inst => {
              const isOpen = inst.connection_status === 'open'
              return (
                <div key={inst.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{inst.instance_name}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isOpen ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {isOpen ? 'Conectada' : inst.connection_status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Última verificação: {formatDateTimeBr(inst.last_seen_at)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleCheckStatus(inst.instance_name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Verificar
                    </button>
                    {!isOpen && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleConnectQr(inst.instance_name)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Conectar via QR
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
