import { useEffect, useState } from 'react'
import { Check, CheckCircle2, Copy, DollarSign, ExternalLink, Flame, SendHorizontal } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatCurrencyBrl, formatDateTimeBr } from '../lib/format'
import type { ClientRecord, FollowupBatchRow, FollowupItemRow } from '../lib/types'

type Props = {
  client: ClientRecord
}

export function FollowupTab({ client }: Props) {
  const [batches, setBatches] = useState<FollowupBatchRow[]>([])
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null)
  const [items, setItems] = useState<FollowupItemRow[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [revenueInputs, setRevenueInputs] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadBatches() {
    setLoading(true)
    const { data } = await supabase
      .from('followup_batches')
      .select('id,client_id,batch_date,status,delivered_at,summary_metrics,created_at')
      .eq('client_id', client.id)
      .order('batch_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(15)

    const list = (data ?? []) as FollowupBatchRow[]
    setBatches(list)
    setSelectedBatchId(prev => (prev && list.some(b => b.id === prev) ? prev : list[0]?.id ?? null))
    setLoading(false)
  }

  useEffect(() => {
    void loadBatches()
  }, [client.id])

  useEffect(() => {
    if (!selectedBatchId) {
      setItems([])
      return
    }
    let active = true
    async function loadItems() {
      const { data } = await supabase
        .from('followup_items')
        .select(
          'id,batch_id,conversation_id,temperature,context_summary,suggested_message,wa_link,executed,executed_at,reengaged,reengaged_at,recovered_value_cents',
        )
        .eq('client_id', client.id)
        .eq('batch_id', selectedBatchId)
        .order('temperature', { ascending: false })

      if (!active) return
      const rows = (data ?? []) as FollowupItemRow[]
      setItems(rows)
      const rev: Record<string, string> = {}
      for (const r of rows) {
        rev[r.id] = r.recovered_value_cents ? (r.recovered_value_cents / 100).toFixed(2) : ''
      }
      setRevenueInputs(rev)
    }
    void loadItems()
    return () => {
      active = false
    }
  }, [client.id, selectedBatchId])

  const selectedBatch = batches.find(b => b.id === selectedBatchId) ?? null

  async function copyMessage(item: FollowupItemRow) {
    await navigator.clipboard.writeText(item.suggested_message)
    setCopiedId(item.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  async function openWhatsApp(waLink: string) {
    if (window.ecnosDesktop) {
      await window.ecnosDesktop.openExternalWaLink(waLink)
    } else if (/^https:\/\/wa\.me\/\d{10,15}$/i.test(waLink)) {
      window.open(waLink, '_blank', 'noopener,noreferrer')
    }
  }

  async function markBatchDelivered() {
    if (!selectedBatch) return
    const { error } = await supabase
      .from('followup_batches')
      .update({ status: 'entregue', delivered_at: new Date().toISOString() })
      .eq('id', selectedBatch.id)
      .eq('client_id', client.id)
    if (!error) await loadBatches()
  }

  async function saveRecoveredValue(itemId: string) {
    setSavingId(itemId)
    const raw = (revenueInputs[itemId] ?? '').replace(',', '.').trim()
    const parsed = raw ? Math.round(Number(raw) * 100) : null
    const valueCents = parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null

    const { error } = await supabase
      .from('followup_items')
      .update({ recovered_value_cents: valueCents })
      .eq('id', itemId)
      .eq('client_id', client.id)

    setSavingId(null)
    if (!error) {
      setItems(prev => prev.map(i => (i.id === itemId ? { ...i, recovered_value_cents: valueCents } : i)))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Fila de Follow-up Pronta (Modo Passivo)</h2>
          <p className="text-sm text-slate-500">
            Mensagens calibradas no briefing da empresa para a equipe copiar e enviar manualmente — zero disparo automático.
          </p>
        </div>

        {selectedBatch && selectedBatch.status !== 'entregue' && (
          <button
            type="button"
            onClick={() => void markBatchDelivered()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
          >
            <SendHorizontal className="w-3.5 h-3.5" />
            Marcar Lote como Entregue (Inicia Auditoria)
          </button>
        )}
      </div>

      {/* Lotes */}
      {batches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {batches.map(b => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBatchId(b.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                selectedBatch?.id === b.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {b.batch_date} · {b.status.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Carregando lotes de follow-up...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          <p className="text-sm font-medium text-slate-700">Nenhum item de follow-up neste lote ainda.</p>
          <p className="text-xs mt-1">
            O agente de follow-up gera as filas automaticamente às Quartas e Sábados às 23:30 BRT.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map(item => (
            <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.temperature === 'quente'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    {item.temperature === 'quente' ? 'QUENTE' : 'MORNO'}
                  </span>
                  {item.executed && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs text-emerald-800">
                      <CheckCircle2 className="w-3 h-3" /> Abordado em {formatDateTimeBr(item.executed_at)}
                    </span>
                  )}
                  {item.reengaged && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs text-blue-800">
                      Reengajado!
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyMessage(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === item.id ? 'Copiada!' : 'Copiar mensagem'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void openWhatsApp(item.wa_link)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir WhatsApp
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600">
                <strong>Contexto:</strong> {item.context_summary}
              </p>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm text-slate-800 whitespace-pre-wrap">
                {item.suggested_message}
              </div>

              {/* Registro opcional de venda recuperada */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-500">
                  {item.recovered_value_cents ? (
                    <span className="text-emerald-700 font-medium">
                      Venda recuperada registrada: {formatCurrencyBrl(item.recovered_value_cents)}
                    </span>
                  ) : (
                    'Registre o valor se este resgate fechou venda:'
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      placeholder="Ex: 1500.00"
                      value={revenueInputs[item.id] ?? ''}
                      onChange={e => setRevenueInputs(prev => ({ ...prev, [item.id]: e.target.value }))}
                      className="w-32 rounded-lg border border-slate-300 pl-7 pr-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingId === item.id}
                    onClick={() => void saveRecoveredValue(item.id)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingId === item.id ? 'Salvando...' : 'Salvar valor'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
