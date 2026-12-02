const DEFAULT_COMMERCIAL_WHATSAPP = '5562985843085'

export type WhatsAppIntent = 'diagnostico' | 'sprint' | 'assessoria'

const INTENT_MESSAGES: Record<WhatsAppIntent, string> = {
  diagnostico:
    'Olá! Vi a apresentação da EcnosAudience e quero agendar um Diagnóstico Comercial do nosso WhatsApp.',
  sprint:
    'Olá! Tenho interesse no Sprint de Auditoria e Resgate de 15 dias da EcnosAudience para avaliar nosso atendimento no WhatsApp.',
  assessoria:
    'Olá! Quero entender como funciona a Assessoria Mensal da EcnosAudience (Fila de Follow-up, Auditoria e Boletim Semanal).',
}

export function getCommercialWhatsAppNumber(): string {
  const raw = import.meta.env.VITE_COMMERCIAL_WHATSAPP as string | undefined
  const digits = (raw ?? DEFAULT_COMMERCIAL_WHATSAPP).replace(/\D/g, '')
  return digits.length >= 10 ? digits : DEFAULT_COMMERCIAL_WHATSAPP
}

export function buildCommercialWhatsAppUrl(intent: WhatsAppIntent = 'diagnostico'): string {
  const phone = getCommercialWhatsAppNumber()
  const message = encodeURIComponent(INTENT_MESSAGES[intent])
  return `https://wa.me/${phone}?text=${message}`
}
