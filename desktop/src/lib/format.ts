export function formatCurrencyBrl(cents: number | null | undefined): string {
  const value = Number(cents ?? 0) / 100
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatMinutesHuman(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—'
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} seg`
  if (minutes < 60) return `${Math.round(minutes * 10) / 10} min`
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

/** Mascara telefone para compartilhamento LGPD (ex.: +55 62 ****-0282). */
export function maskPhoneLgpd(phone: string | null | undefined, masked: boolean): string {
  if (!phone) return 'Sem número'
  if (!masked) return phone
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 8) return '****'
  return `+${digits.slice(0, 4)} ****-${digits.slice(-4)}`
}

export function normalizePhoneInputE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `+55${digits}`
  }
  return `+${digits}`
}

export function maskPhonesInText(text: string, masked: boolean): string {
  if (!masked) return text
  return text.replace(/(\+?\d{2}\s?\(?\d{2}\)?\s?9?\d{4}-?)(\d{4})/g, '***-$2')
}

/**
 * Calcula o início da janela civil em America/Sao_Paulo (UTC-3 fixo) para N dias inclusivos.
 * Alinhado exatamente ao coletor/auditor do backend.
 */
export function computeBrtCivilWindowStart(now: Date, days: number): Date {
  const safeDays = Math.max(1, Math.floor(days))
  const BRT_OFFSET_MS = 3 * 3_600_000
  const brtNow = new Date(now.getTime() - BRT_OFFSET_MS)
  const startOfTodayBrtUtcMs =
    Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate(), 0, 0, 0, 0) + BRT_OFFSET_MS
  return new Date(startOfTodayBrtUtcMs - (safeDays - 1) * 86_400_000)
}
