import type { AcquisitionChannel, DailyEntryPoint } from './types'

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

export function resolveAcquisitionChannel(
  leadSource: string | null | undefined,
  adContext: Record<string, unknown> | null | undefined,
): AcquisitionChannel {
  if (leadSource === 'meta_ads') {
    const hints = [adContext?.sourceUrl, adContext?.mediaUrl, adContext?.sourceType]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ')
    return /instagram\.com|ig_ads/i.test(hints) ? 'instagram_ads' : 'facebook_ads'
  }
  return 'organico'
}

export function formatBrShortDate(date: Date): string {
  const BRT_OFFSET_MS = 3 * 3_600_000
  const brt = new Date(date.getTime() - BRT_OFFSET_MS)
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(brt.getUTCDate()).padStart(2, '0')
  return `${d}/${m}`
}

export function formatBrDayKey(date: Date): string {
  const BRT_OFFSET_MS = 3 * 3_600_000
  const brt = new Date(date.getTime() - BRT_OFFSET_MS)
  const y = brt.getUTCFullYear()
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(brt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function buildDailyEntriesBrt(
  items: { entryAt: string | null; channel: AcquisitionChannel }[],
  sinceDate: Date,
  now: Date = new Date(),
): DailyEntryPoint[] {
  const map = new Map<string, DailyEntryPoint>()
  const start = computeBrtCivilWindowStart(sinceDate, 1)
  const end = computeBrtCivilWindowStart(now, 1)

  for (let ms = start.getTime(); ms <= end.getTime(); ms += 86_400_000) {
    const dt = new Date(ms)
    map.set(formatBrDayKey(dt), {
      label: formatBrShortDate(dt),
      instagramAds: 0,
      facebookAds: 0,
      organic: 0,
      total: 0,
    })
  }

  for (const item of items) {
    if (!item.entryAt) continue
    const ts = Date.parse(item.entryAt)
    if (!Number.isFinite(ts)) continue
    const bucket = map.get(formatBrDayKey(new Date(ts)))
    if (!bucket) continue
    if (item.channel === 'instagram_ads') bucket.instagramAds += 1
    else if (item.channel === 'facebook_ads') bucket.facebookAds += 1
    else bucket.organic += 1
    bucket.total += 1
  }

  return [...map.values()]
}
