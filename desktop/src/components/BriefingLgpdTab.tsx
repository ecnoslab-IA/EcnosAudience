import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Save,
  Shield,
  ShieldBan,
  Trash2,
  UserX,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatDateTimeBr, normalizePhoneInputE164 } from '../lib/format'
import type { BlacklistRow, ClientBriefing, ClientRecord, LgpdAuditLogRow } from '../lib/types'

type Props = {
  client: ClientRecord
  userId: string
  onClientUpdated: () => Promise<void>
}

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
}

function arrayToLines(arr?: string[]): string {
  return Array.isArray(arr) ? arr.join('\n') : ''
}

export function BriefingLgpdTab({ client, userId, onClientUpdated }: Props) {
  // Briefing state
  const [objetivo, setObjetivo] = useState(client.briefing?.objetivo_whatsapp ?? 'venda_servico')
  const [ticketMedio, setTicketMedio] = useState(
    client.ticket_medio_cents ? (client.ticket_medio_cents / 100).toFixed(2) : '',
  )
  const [produtos, setProdutos] = useState(arrayToLines(client.briefing?.produtos))
  const [faixaPreco, setFaixaPreco] = useState(client.briefing?.faixa_preco ?? '')
  const [diferenciais, setDiferenciais] = useState(arrayToLines(client.briefing?.diferenciais))
  const [objecoes, setObjecoes] = useState(arrayToLines(client.briefing?.objecoes_comuns))
  const [tomDeVoz, setTomDeVoz] = useState(client.briefing?.tom_de_voz ?? '')
  const [regrasProibidas, setRegrasProibidas] = useState(arrayToLines(client.briefing?.regras_proibidas))
  const [horario, setHorario] = useState(client.briefing?.horario_atendimento ?? '')
  const [observacoes, setObservacoes] = useState(client.briefing?.observacoes_extras ?? '')
  const [grupoEntrega, setGrupoEntrega] = useState(client.whatsapp_group_entrega ?? '')
  const [savingBriefing, setSavingBriefing] = useState(false)
  const [briefingMsg, setBriefingMsg] = useState<string | null>(null)

  // Blacklist state
  const [blacklist, setBlacklist] = useState<BlacklistRow[]>([])
  const [newPhone, setNewPhone] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [blacklistError, setBlacklistError] = useState<string | null>(null)

  // LGPD state
  const [retentionDays, setRetentionDays] = useState<number>(client.lgpd_retention_days || 90)
  const [dpoContact, setDpoContact] = useState(client.lgpd_dpo_contact ?? '')
  const [lgpdLogs, setLgpdLogs] = useState<LgpdAuditLogRow[]>([])
  const [erasePhone, setErasePhone] = useState('')
  const [eraseAddBlacklist, setEraseAddBlacklist] = useState(true)
  const [eraseConfirm, setEraseConfirm] = useState(false)
  const [lgpdFeedback, setLgpdFeedback] = useState<string | null>(null)
  const [busyLgpd, setBusyLgpd] = useState(false)

  useEffect(() => {
    setObjetivo(client.briefing?.objetivo_whatsapp ?? 'venda_servico')
    setTicketMedio(client.ticket_medio_cents ? (client.ticket_medio_cents / 100).toFixed(2) : '')
    setProdutos(arrayToLines(client.briefing?.produtos))
    setFaixaPreco(client.briefing?.faixa_preco ?? '')
    setDiferenciais(arrayToLines(client.briefing?.diferenciais))
    setObjecoes(arrayToLines(client.briefing?.objecoes_comuns))
    setTomDeVoz(client.briefing?.tom_de_voz ?? '')
    setRegrasProibidas(arrayToLines(client.briefing?.regras_proibidas))
    setHorario(client.briefing?.horario_atendimento ?? '')
    setObservacoes(client.briefing?.observacoes_extras ?? '')
    setGrupoEntrega(client.whatsapp_group_entrega ?? '')
    setRetentionDays(client.lgpd_retention_days || 90)
    setDpoContact(client.lgpd_dpo_contact ?? '')
  }, [client])

  async function loadSecurityData() {
    const [blRes, logsRes] = await Promise.all([
      supabase
        .from('client_blacklist')
        .select('id,client_id,phone_e164,label,created_at')
        .eq('client_id', client.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('lgpd_audit_logs')
        .select('id,action,target_hash,metadata,created_at')
        .eq('client_id', client.id)
        .order('created_at', { ascending: false })
        .limit(15),
    ])
    setBlacklist((blRes.data ?? []) as BlacklistRow[])
    setLgpdLogs((logsRes.data ?? []) as LgpdAuditLogRow[])
  }

  useEffect(() => {
    void loadSecurityData()
  }, [client.id])

  async function handleSaveBriefing(e: FormEvent) {
    e.preventDefault()
    setSavingBriefing(true)
    setBriefingMsg(null)

    const parsedTicket = Math.max(0, Math.round((Number(ticketMedio.replace(',', '.')) || 0) * 100))
    const briefing: ClientBriefing = {
      objetivo_whatsapp: objetivo,
      produtos: linesToArray(produtos),
      faixa_preco: faixaPreco.trim(),
      diferenciais: linesToArray(diferenciais),
      objecoes_comuns: linesToArray(objecoes),
      tom_de_voz: tomDeVoz.trim(),
      regras_proibidas: linesToArray(regrasProibidas),
      horario_atendimento: horario.trim(),
      observacoes_extras: observacoes.trim(),
    }

    const { error } = await supabase
      .from('clients')
      .update({
        ticket_medio_cents: parsedTicket,
        whatsapp_group_entrega: grupoEntrega.trim() || null,
        briefing,
      })
      .eq('id', client.id)

    setSavingBriefing(false)
    if (error) {
      setBriefingMsg(`Erro ao salvar: ${error.message}`)
      return
    }

    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'briefing_updated',
      metadata: { objetivo_whatsapp: objetivo },
    })

    setBriefingMsg('Briefing salvo com sucesso! A próxima auditoria já usará essas informações.')
    await onClientUpdated()
    await loadSecurityData()
  }

  async function handleAddBlacklist(e: FormEvent) {
    e.preventDefault()
    setBlacklistError(null)
    const normalized = normalizePhoneInputE164(newPhone)
    if (!normalized) {
      setBlacklistError('Informe um telefone válido com DDD (ex: 62999998888).')
      return
    }
    const { error } = await supabase.from('client_blacklist').insert({
      client_id: client.id,
      phone_e164: normalized,
      label: newLabel.trim() || null,
    })
    if (error) {
      setBlacklistError(error.message.includes('duplicate') ? 'Número já está na blacklist.' : error.message)
      return
    }
    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'blacklist_added',
      metadata: { label: newLabel.trim() || null },
    })
    setNewPhone('')
    setNewLabel('')
    await loadSecurityData()
  }

  async function handleDeleteBlacklist(row: BlacklistRow) {
    await supabase.from('client_blacklist').delete().eq('id', row.id).eq('client_id', client.id)
    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'blacklist_removed',
      metadata: { label: row.label },
    })
    await loadSecurityData()
  }

  async function handleSaveLgpdGovernance() {
    setBusyLgpd(true)
    setLgpdFeedback(null)
    const { error } = await supabase
      .from('clients')
      .update({
        lgpd_retention_days: retentionDays,
        lgpd_dpo_contact: dpoContact.trim() || null,
      })
      .eq('id', client.id)
    setBusyLgpd(false)
    if (error) {
      setLgpdFeedback(`Erro: ${error.message}`)
      return
    }
    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'retention_updated',
      metadata: { retention_days: retentionDays },
    })
    setLgpdFeedback('Política de retenção e contato do Encarregado (DPO) salvos.')
    await onClientUpdated()
    await loadSecurityData()
  }

  async function handleAcceptDpa() {
    setBusyLgpd(true)
    setLgpdFeedback(null)
    const nowIso = new Date().toISOString()
    const { error } = await supabase
      .from('clients')
      .update({
        lgpd_dpa_accepted_at: nowIso,
        lgpd_dpa_accepted_by: userId,
      })
      .eq('id', client.id)
    setBusyLgpd(false)
    if (error) {
      setLgpdFeedback(`Erro: ${error.message}`)
      return
    }
    await supabase.from('lgpd_audit_logs').insert({
      client_id: client.id,
      actor_user_id: userId,
      action: 'dpa_accepted',
      metadata: { accepted_at: nowIso },
    })
    setLgpdFeedback('Termo de Operador de Dados LGPD (Art. 39) registrado com carimbo de data/hora.')
    await onClientUpdated()
    await loadSecurityData()
  }

  async function handlePurgeExpired() {
    setBusyLgpd(true)
    setLgpdFeedback(null)
    const { data, error } = await supabase.rpc('lgpd_purge_expired_data', {
      p_client_id: client.id,
    })
    setBusyLgpd(false)
    if (error) {
      setLgpdFeedback(`Erro no expurgo: ${error.message}`)
      return
    }
    const res = data as { deleted_messages?: number; retention_days?: number }
    setLgpdFeedback(
      `Expurgo LGPD concluído: ${res.deleted_messages ?? 0} mensagem(ns) acima de ${res.retention_days ?? retentionDays} dias removida(s).`,
    )
    await loadSecurityData()
  }

  async function handleEraseContact(e: FormEvent) {
    e.preventDefault()
    if (!eraseConfirm) {
      setLgpdFeedback('Marque a caixa de confirmação antes de executar a eliminação definitiva.')
      return
    }
    setBusyLgpd(true)
    setLgpdFeedback(null)
    const { data, error } = await supabase.rpc('lgpd_erase_contact', {
      p_client_id: client.id,
      p_phone_e164: erasePhone,
      p_add_to_blacklist: eraseAddBlacklist,
    })
    setBusyLgpd(false)
    if (error) {
      setLgpdFeedback(`Erro na eliminação LGPD: ${error.message}`)
      return
    }
    const res = data as { deleted_conversations?: number }
    setLgpdFeedback(
      `Direito ao Esquecimento (Art. 18, VI) executado: ${res.deleted_conversations ?? 0} conversa(s) eliminada(s) em cascata e hash registrado na trilha LGPD.`,
    )
    setErasePhone('')
    setEraseConfirm(false)
    await loadSecurityData()
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Briefing Comercial, Blacklist & LGPD</h2>
        <p className="text-sm text-slate-500">
          Alimente a IA com o contexto real da operação, proteja números privados e gerencie a conformidade LGPD.
        </p>
      </div>

      {/* SEÇÃO 1: BRIEFING COMERCIAL */}
      <form onSubmit={handleSaveBriefing} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">1. Briefing Comercial da Operação</h3>
            <p className="text-xs text-slate-500">
              Usado exclusivamente pela auditoria e follow-up deste cliente — nunca compartilhado com outras empresas.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingBriefing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingBriefing ? 'Salvando...' : 'Salvar Briefing'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Objetivo principal deste WhatsApp
            </label>
            <select
              value={objetivo}
              onChange={e => setObjetivo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="venda_servico">Venda de Serviço</option>
              <option value="venda_produto">Venda de Produto</option>
              <option value="agendamento_reuniao">Agendamento de Reunião / Consulta / Visita</option>
              <option value="orcamento_proposta">Envio de Orçamento / Proposta</option>
              <option value="misto">Misto (Venda + Agendamento)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ticket Médio (R$)</label>
            <input
              type="text"
              value={ticketMedio}
              onChange={e => setTicketMedio(e.target.value)}
              placeholder="Ex: 2500.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Faixa de Preço / Condições</label>
            <input
              type="text"
              value={faixaPreco}
              onChange={e => setFaixaPreco(e.target.value)}
              placeholder="Ex: A partir de R$ 1.200 em até 6x"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Produtos / Serviços principais (1 por linha)
            </label>
            <textarea
              rows={3}
              value={produtos}
              onChange={e => setProdutos(e.target.value)}
              placeholder="Ex:&#10;Avaliação estética facial&#10;Harmonização completa"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Diferenciais da empresa (1 por linha)
            </label>
            <textarea
              rows={3}
              value={diferenciais}
              onChange={e => setDiferenciais(e.target.value)}
              placeholder="Ex:&#10;Atendimento personalizado&#10;Garantia de 12 meses"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Objeções mais comuns dos leads (1 por linha)
            </label>
            <textarea
              rows={3}
              value={objecoes}
              onChange={e => setObjecoes(e.target.value)}
              placeholder="Ex:&#10;Achei caro&#10;Vou falar com meu sócio/cônjuge"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Regras proibidas / o que nunca prometer (1 por linha)
            </label>
            <textarea
              rows={3}
              value={regrasProibidas}
              onChange={e => setRegrasProibidas(e.target.value)}
              placeholder="Ex:&#10;Nunca dar desconto sem aprovação&#10;Nunca prometer entrega no mesmo dia"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tom de voz da marca</label>
            <input
              type="text"
              value={tomDeVoz}
              onChange={e => setTomDeVoz(e.target.value)}
              placeholder="Ex: Acolhedor, consultivo, sem excesso de emojis"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Horário de atendimento</label>
            <input
              type="text"
              value={horario}
              onChange={e => setHorario(e.target.value)}
              placeholder="Ex: Seg–Sex 08h às 18h, Sáb 08h às 12h"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Canal/Grupo de Entrega</label>
            <input
              type="text"
              value={grupoEntrega}
              onChange={e => setGrupoEntrega(e.target.value)}
              placeholder="Nome ou ID do grupo com o gestor"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Como deve ser conduzido o atendimento ideal / observações extras
          </label>
          <textarea
            rows={2}
            value={observacoes}
            onChange={e => setObservacoes(e.target.value)}
            placeholder="Descreva o passo a passo ideal de qualificação, abordagem ou fechamento que a auditoria deve cobrar da equipe."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {briefingMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
            {briefingMsg}
          </div>
        )}
      </form>

      {/* SEÇÃO 2: BLACKLIST DE PRIVACIDADE */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ShieldBan className="w-4 h-4 text-slate-700" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">2. Blacklist de Privacidade (Bloqueio antes de gravar)</h3>
            <p className="text-xs text-slate-500">
              Números pessoais, família, sócios e fornecedores cadastrados aqui são descartados antes de gravar qualquer texto ou áudio.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddBlacklist} className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            value={newPhone}
            onChange={e => setNewPhone(e.target.value)}
            placeholder="Telefone com DDD (ex: 62999998888)"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <input
            type="text"
            value={newLabel}
            onChange={e => setNewLabel(e.target.value)}
            placeholder="Identificação (ex: Esposa, Sócio, Fornecedor)"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar
          </button>
        </form>

        {blacklistError && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
            {blacklistError}
          </div>
        )}

        {blacklist.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum número cadastrado na blacklist no momento.</p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {blacklist.map(row => (
              <div key={row.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-slate-900">{row.phone_e164}</span>
                  {row.label && <span className="ml-2 text-slate-500">— {row.label}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteBlacklist(row)}
                  className="text-rose-600 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remover
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SEÇÃO 3: PROTOCOLOS LGPD (LEI Nº 13.709/2018) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Shield className="w-4 h-4 text-emerald-700" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              3. Governança & Conformidade LGPD (Lei nº 13.709/2018)
            </h3>
            <p className="text-xs text-slate-500">
              Isolamento por Row-Level Security (RLS), minimização de dados, prazo de retenção, Direito ao Esquecimento (Art. 18) e trilha de auditoria imutável.
            </p>
          </div>
        </div>

        {/* Aceite DPA / Art. 39 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700 max-w-2xl">
            <div className="font-semibold text-slate-900">
              Termo de Operador de Dados (Art. 39 LGPD) — Controlador: {client.name}
            </div>
            <p className="mt-1">
              O tratamento das conversas comerciais ocorre exclusivamente para auditoria interna e melhoria do atendimento
              da própria empresa, em modo 100% passivo e sem compartilhamento entre clientes.
            </p>
          </div>
          {client.lgpd_dpa_accepted_at ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" /> Aceito em {formatDateTimeBr(client.lgpd_dpa_accepted_at)}
            </span>
          ) : (
            <button
              type="button"
              disabled={busyLgpd}
              onClick={() => void handleAcceptDpa()}
              className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 cursor-pointer"
            >
              Registrar Ciência LGPD
            </button>
          )}
        </div>

        {/* Retenção & DPO */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Prazo de retenção de mensagens (Art. 15/16)
            </label>
            <select
              value={retentionDays}
              onChange={e => setRetentionDays(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value={30}>30 dias</option>
              <option value={60}>60 dias</option>
              <option value={90}>90 dias (Recomendado)</option>
              <option value={180}>180 dias</option>
              <option value={365}>365 dias</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contato do Encarregado / DPO da empresa
            </label>
            <input
              type="text"
              value={dpoContact}
              onChange={e => setDpoContact(e.target.value)}
              placeholder="dpo@empresa.com.br"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyLgpd}
              onClick={() => void handleSaveLgpdGovernance()}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Salvar Política
            </button>
            <button
              type="button"
              disabled={busyLgpd}
              onClick={() => void handlePurgeExpired()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Expurgar Expiradas
            </button>
          </div>
        </div>

        {/* Direito ao Esquecimento (Art. 18, VI) */}
        <form onSubmit={handleEraseContact} className="rounded-lg border border-rose-200 bg-rose-50/40 p-4 space-y-3">
          <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
            <UserX className="w-4 h-4" />
            Direito à Eliminação / Esquecimento de Titular (Art. 18, VI LGPD)
          </div>
          <p className="text-xs text-slate-600">
            Apaga permanentemente todas as conversas, mensagens, transcrições e itens de follow-up de um número específico
            neste cliente, registrando apenas um hash SHA-256 anônimo na trilha LGPD.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              required
              value={erasePhone}
              onChange={e => setErasePhone(e.target.value)}
              placeholder="Telefone do titular (ex: 62999998888)"
              className="flex-1 min-w-[220px] rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={eraseAddBlacklist}
                onChange={e => setEraseAddBlacklist(e.target.checked)}
              />
              Incluir também na Blacklist
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-rose-800 font-medium">
              <input
                type="checkbox"
                checked={eraseConfirm}
                onChange={e => setEraseConfirm(e.target.checked)}
              />
              <AlertTriangle className="w-3.5 h-3.5" /> Confirmo a eliminação irreversível dos dados deste titular
            </label>
            <button
              type="submit"
              disabled={busyLgpd || !eraseConfirm}
              className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              Eliminar Dados do Titular
            </button>
          </div>
        </form>

        {lgpdFeedback && (
          <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-800">
            {lgpdFeedback}
          </div>
        )}

        {/* Trilha de Auditoria LGPD */}
        <div>
          <h4 className="text-xs font-semibold text-slate-700 mb-2">Trilha de Auditoria LGPD (Imutável)</h4>
          {lgpdLogs.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhum evento registrado ainda.</p>
          ) : (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              {lgpdLogs.map(log => (
                <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-medium text-slate-800">{log.action}</span>
                    {log.target_hash && (
                      <span className="ml-2 text-slate-400 font-mono">sha256:{log.target_hash.slice(0, 12)}…</span>
                    )}
                  </div>
                  <span className="text-slate-500">{formatDateTimeBr(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
