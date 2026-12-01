export type ClientBriefing = {
  objetivo_whatsapp?: string
  produtos?: string[]
  faixa_preco?: string
  diferenciais?: string[]
  objecoes_comuns?: string[]
  tom_de_voz?: string
  regras_proibidas?: string[]
  horario_atendimento?: string
  observacoes_extras?: string
}

export type ClientRecord = {
  id: string
  name: string
  slug: string
  status: 'onboarding' | 'sprint' | 'active' | 'paused'
  ticket_medio_cents: number
  whatsapp_group_entrega: string | null
  briefing: ClientBriefing
  lgpd_retention_days: number
  lgpd_dpo_contact: string | null
  lgpd_dpa_accepted_at: string | null
  created_at: string
}

export type ClientUserMembership = {
  id: string
  user_id: string
  client_id: string | null
  role: 'admin' | 'client'
  full_name: string | null
}

export type SafeInstanceRecord = {
  id: string
  client_id: string
  instance_name: string
  connection_status: string
  last_seen_at: string | null
  created_at: string
}

export type ConversationRow = {
  id: string
  contact_name: string | null
  phone_e164: string | null
  lead_source: string | null
  is_commercial_lead: boolean | null
  temperature: string | null
  funnel_stage: string | null
  contact_status: string
  first_inbound_at: string | null
  first_response_at: string | null
  last_inbound_at: string | null
  last_outbound_at: string | null
  last_message_at: string | null
}

export type AuditReportRow = {
  id: string
  client_id: string
  period_type: 'diario' | 'semanal' | 'sprint'
  period_start: string
  period_end: string
  metrics: Record<string, unknown>
  objections: unknown[]
  highlights: Record<string, unknown>
  markdown_content: string
  created_at: string
}

export type AuditRecommendationRow = {
  id: string
  slug_key: string
  category: string
  title: string
  recommendation: string
  status: 'pendente' | 'em_observacao' | 'aplicada' | 'ignorada' | 'resolvida'
  times_suggested: number
  evidence_notes: string | null
  last_checked_at: string
}

export type FollowupBatchRow = {
  id: string
  client_id: string
  batch_date: string
  status: 'rascunho' | 'aprovado' | 'entregue'
  delivered_at: string | null
  summary_metrics: Record<string, unknown>
  created_at: string
}

export type FollowupItemRow = {
  id: string
  batch_id: string
  conversation_id: string
  temperature: 'quente' | 'morno'
  context_summary: string
  suggested_message: string
  wa_link: string
  executed: boolean
  executed_at: string | null
  reengaged: boolean
  reengaged_at: string | null
  recovered_value_cents: number | null
}

export type BlacklistRow = {
  id: string
  client_id: string
  phone_e164: string
  label: string | null
  created_at: string
}

export type LgpdAuditLogRow = {
  id: string
  action: string
  target_hash: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export type UpdateStatus = {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'not-available' | 'error'
  version?: string
  percent?: number
  message?: string
}

declare global {
  interface Window {
    ecnosDesktop?: {
      exportPdf: (suggestedName?: string) => Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>
      openExternalWaLink: (url: string) => Promise<{ ok: boolean; error?: string }>
      getAppVersion: () => Promise<string>
      checkForUpdates: () => Promise<{ ok: boolean; error?: string }>
      restartToUpdate: () => Promise<void>
      onUpdateStatus: (callback: (state: UpdateStatus) => void) => () => void
    }
  }
}
