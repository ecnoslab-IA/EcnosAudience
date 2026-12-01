/**
 * Utilitários puros para normalização de telefone E.164, JIDs do WhatsApp,
 * links wa.me e comparação segura contra a client_blacklist.
 */

export function isGroupOrBroadcastJid(jid: string): boolean {
  const normalized = jid.trim().toLowerCase()
  return (
    normalized.endsWith('@g.us') ||
    normalized.endsWith('@broadcast') ||
    normalized === 'status@broadcast' ||
    normalized.endsWith('@newsletter')
  )
}

export function isLidJid(jid: string): boolean {
  return jid.trim().toLowerCase().endsWith('@lid')
}

/**
 * Normaliza telefone brasileiro ou internacional para E.164 (`+5511999998888`).
 * Retorna `null` para strings sem dígitos suficientes ou JIDs @lid/@g.us.
 */
export function normalizePhoneE164(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || isGroupOrBroadcastJid(trimmed) || isLidJid(trimmed)) return null

  const hasExplicitPlus = trimmed.startsWith('+')
  const withoutDomain = trimmed.replace(/@.+$/, '').split(':')[0] ?? ''
  const digits = withoutDomain.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null

  // Números brasileiros locais (10 ou 11 dígitos sem '+' explícito e sem DDI 55)
  if (!hasExplicitPlus && (digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `+55${digits}`
  }

  return `+${digits}`
}

/**
 * Gera variantes equivalentes de um telefone brasileiro (com e sem o 9º dígito)
 * para garantir que a blacklist bloqueie o contato mesmo quando o WhatsApp omite o 9.
 */
export function phoneMatchVariants(phoneE164: string): string[] {
  const digits = phoneE164.replace(/\D/g, '')
  if (!digits) return []

  const variants = new Set<string>([`+${digits}`])

  if (digits.startsWith('55') && digits.length === 13 && digits[4] === '9') {
    // +55 DD 9 XXXX-XXXX -> também checa +55 DD XXXX-XXXX
    variants.add(`+${digits.slice(0, 4)}${digits.slice(5)}`)
  } else if (digits.startsWith('55') && digits.length === 12) {
    // +55 DD XXXX-XXXX -> também checa +55 DD 9 XXXX-XXXX
    variants.add(`+${digits.slice(0, 4)}9${digits.slice(4)}`)
  }

  return [...variants]
}

export function isPhoneBlacklisted(
  phoneE164: string | null,
  blacklistedPhones: Iterable<string>,
): boolean {
  if (!phoneE164) return false
  const targetVariants = new Set(phoneMatchVariants(phoneE164))
  if (targetVariants.size === 0) return false

  for (const entry of blacklistedPhones) {
    const normalized = normalizePhoneE164(entry)
    if (!normalized) continue
    for (const variant of phoneMatchVariants(normalized)) {
      if (targetVariants.has(variant)) return true
    }
  }
  return false
}

export function buildWaLink(phoneE164: string | null): string | null {
  if (!phoneE164) return null
  const digits = phoneE164.replace(/\D/g, '')
  return digits.length >= 10 ? `https://wa.me/${digits}` : null
}
