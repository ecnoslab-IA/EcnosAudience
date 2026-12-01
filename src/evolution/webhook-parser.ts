/**
 * Parser puro de eventos da Evolution API / Baileys.
 * Portado da engenharia validada do AIRBNB e adaptado para modo 100% passivo multi-tenant.
 */

import { isGroupOrBroadcastJid, isLidJid, normalizePhoneE164 } from '../lib/phone.js'

export const WEBHOOK_SECRET_HEADER = 'x-ecnos-webhook'

export type MessageType =
  | 'texto'
  | 'audio'
  | 'imagem'
  | 'video'
  | 'documento'
  | 'vcard'
  | 'outro'

export type RawMessageType = MessageType | 'figurinha' | 'reacao' | 'protocolo'

export type AdContext = {
  sourceType?: string
  sourceId?: string
  sourceUrl?: string
  title?: string
  body?: string
  ctwaClid?: string
}

export type EvolutionWebhookEvent =
  | {
      tipo: 'mensagem'
      instancia: string
      remoteJid: string
      lidJid?: string
      phoneE164: string | null
      contactName: string | null
      externalId: string
      fromMe: boolean
      msgType: MessageType
      textContent: string
      mediaMime: string | null
      mediaOrigin?: { key: unknown; message: unknown }
      quotedExternalId?: string
      leadSource?: 'meta_ads'
      adContext?: AdContext
      occurredAt: Date
      timestampValido: boolean
    }
  | {
      tipo: 'conexao'
      instancia: string
      estado: string
    }
  | {
      tipo: 'ignorado'
      motivo: string
    }

/** Comparação em tempo constante para evitar vazamento por timing attack. */
export function segredoConfere(recebido: string | null | undefined, esperado: string): boolean {
  if (!recebido || !esperado) return false
  if (recebido.length !== esperado.length) return false

  let diferenca = 0
  for (let i = 0; i < recebido.length; i += 1) {
    diferenca |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  }
  return diferenca === 0
}

function textoDeVcard(contato: unknown): string {
  if (!contato || typeof contato !== 'object') return ''
  const c = contato as Record<string, unknown>
  const vcard = typeof c.vcard === 'string' ? c.vcard : ''
  const fn = vcard.match(/^FN(?:\s*;[^:]*)?:(.+)$/im)?.[1]?.trim()
  const nome = (typeof c.displayName === 'string' ? c.displayName.trim() : '') || fn || ''
  const telLinha = vcard.match(/^(?:[A-Za-z0-9-]+\.)?TEL([^:\r\n]*):([^\r\n]+)$/im)
  const waid = telLinha?.[1]?.match(/waid=(\d+)/i)?.[1]
  const telVisivel = telLinha?.[2]?.trim()
  const telefone = telVisivel || (waid ? `+${waid}` : '')
  if (nome && telefone) return `${nome} (${telefone})`
  return nome || telefone
}

function jidAlternativoDe(key: Record<string, unknown>): string {
  for (const bruto of [key.remoteJidAlt, key.senderPn, key.participantAlt, key.participant]) {
    if (typeof bruto !== 'string') continue
    const trimmed = bruto.trim()
    if (!trimmed || isGroupOrBroadcastJid(trimmed) || isLidJid(trimmed)) continue
    if (/^\d+@s\.whatsapp\.net$/.test(trimmed)) return trimmed
    const e164 = normalizePhoneE164(trimmed)
    if (e164) return `${e164.slice(1)}@s.whatsapp.net`
  }
  return ''
}

function quotedStanzaDe(dados: Record<string, unknown>): string | undefined {
  const ctxDireto = (dados.contextInfo as Record<string, unknown> | undefined)?.stanzaId
  if (typeof ctxDireto === 'string' && ctxDireto) return ctxDireto

  const msg = dados.message as Record<string, unknown> | undefined
  if (!msg || typeof msg !== 'object') return undefined

  const ctxMsg = (msg.contextInfo as Record<string, unknown> | undefined)?.stanzaId
  if (typeof ctxMsg === 'string' && ctxMsg) return ctxMsg

  for (const bloco of Object.values(msg)) {
    if (!bloco || typeof bloco !== 'object') continue
    const stanza = ((bloco as Record<string, unknown>).contextInfo as Record<string, unknown> | undefined)?.stanzaId
    if (typeof stanza === 'string' && stanza) return stanza
  }
  return undefined
}

function extrairContextInfo(dados: Record<string, unknown>): Record<string, unknown>[] {
  const contexts: Record<string, unknown>[] = []
  const pushIfObj = (val: unknown) => {
    if (val && typeof val === 'object') contexts.push(val as Record<string, unknown>)
  }
  pushIfObj(dados.contextInfo)
  const msg = dados.message as Record<string, unknown> | undefined
  if (msg && typeof msg === 'object') {
    pushIfObj(msg.contextInfo)
    for (const bloco of Object.values(msg)) {
      if (bloco && typeof bloco === 'object') {
        pushIfObj((bloco as Record<string, unknown>).contextInfo)
      }
    }
  }
  return contexts
}

/** Detecta origem Meta Ads (Click-to-WhatsApp / CTWA) nos metadados do Baileys. */
export function extrairOrigemMetaAds(dados: Record<string, unknown>): AdContext | undefined {
  for (const ctx of extrairContextInfo(dados)) {
    const adReply = ctx.externalAdReply as Record<string, unknown> | undefined
    const conversionSource = String(ctx.conversionSource ?? ctx.entryPointConversionSource ?? '').trim()
    const ctwaClid =
      (typeof adReply?.ctwaClid === 'string' && adReply.ctwaClid.trim()) ||
      (typeof ctx.ctwaClid === 'string' && ctx.ctwaClid.trim()) ||
      undefined

    const isMetaConversion = /fb_ads|ig_ads|ctwa|meta/i.test(conversionSource)
    const isAdReply = Boolean(
      adReply &&
        typeof adReply === 'object' &&
        (ctwaClid ||
          String(adReply.sourceType ?? '').toLowerCase() === 'ad' ||
          typeof adReply.sourceId === 'string' ||
          /fb\.me|facebook\.com|instagram\.com|meta/i.test(String(adReply.sourceUrl ?? ''))),
    )

    if (isAdReply || isMetaConversion || ctwaClid) {
      const result: AdContext = {}
      if (typeof adReply?.sourceType === 'string' && adReply.sourceType) result.sourceType = adReply.sourceType
      else if (conversionSource) result.sourceType = conversionSource
      if (typeof adReply?.sourceId === 'string' && adReply.sourceId) result.sourceId = adReply.sourceId
      if (typeof adReply?.sourceUrl === 'string' && adReply.sourceUrl) result.sourceUrl = adReply.sourceUrl
      if (typeof adReply?.title === 'string' && adReply.title) result.title = adReply.title.slice(0, 200)
      if (typeof adReply?.body === 'string' && adReply.body) result.body = adReply.body.slice(0, 300)
      if (ctwaClid) result.ctwaClid = ctwaClid
      return result
    }
  }
  return undefined
}

function unwrapDocumentCaptionMessage(message: Record<string, unknown>): Record<string, unknown> {
  const wrapper = message.documentWithCaptionMessage as Record<string, unknown> | undefined
  const inner = (wrapper?.message as Record<string, unknown> | undefined)?.documentMessage
  if (inner && typeof inner === 'object') {
    return { ...message, documentMessage: inner }
  }
  return message
}

export function textoDaMensagem(message: unknown): string {
  if (!message || typeof message !== 'object') return ''
  const m = unwrapDocumentCaptionMessage(message as Record<string, unknown>)

  if (typeof m.conversation === 'string') return m.conversation.trim()

  const candidatos = ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage']
  for (const chave of candidatos) {
    const bloco = m[chave]
    if (bloco && typeof bloco === 'object') {
      const obj = bloco as Record<string, unknown>
      const texto = obj.text ?? obj.caption
      if (typeof texto === 'string' && texto.trim()) return texto.trim()
      if (chave === 'documentMessage' && typeof obj.fileName === 'string' && obj.fileName.trim()) {
        return `[Documento: ${obj.fileName.trim()}]`
      }
    }
  }

  if (m.contactMessage) {
    const contato = textoDeVcard(m.contactMessage)
    return contato ? `Contato encaminhado: ${contato}` : 'Contato encaminhado'
  }

  if (m.contactsArrayMessage && typeof m.contactsArrayMessage === 'object') {
    const bruto = (m.contactsArrayMessage as Record<string, unknown>).contacts
    const lista = Array.isArray(bruto) ? bruto.map(textoDeVcard).filter(Boolean).join(', ') : ''
    return lista ? `Contato encaminhado: ${lista}` : 'Contato encaminhado'
  }

  return ''
}

export function mimeDaMensagem(message: unknown): string | null {
  if (!message || typeof message !== 'object') return null
  const m = unwrapDocumentCaptionMessage(message as Record<string, unknown>)
  for (const chave of ['audioMessage', 'imageMessage', 'videoMessage', 'documentMessage']) {
    const bloco = m[chave]
    if (bloco && typeof bloco === 'object') {
      const mime = (bloco as Record<string, unknown>).mimetype
      if (typeof mime === 'string' && mime.trim()) return mime.trim()
    }
  }
  return null
}

/** `messageTimestamp` chega em segundos (às vezes string). */
export function instanteDaMensagem(bruto: unknown, agora: () => Date = () => new Date()): Date {
  const segundos = typeof bruto === 'string' ? Number(bruto) : typeof bruto === 'number' ? bruto : NaN
  if (!Number.isFinite(segundos) || segundos <= 0) return agora()
  return new Date(segundos * 1000)
}

export function tipoBrutoDaMensagem(message: unknown): RawMessageType {
  if (!message || typeof message !== 'object') return 'outro'
  const m = message as Record<string, unknown>
  if (m.reactionMessage) return 'reacao'
  if (m.protocolMessage || m.editedMessage) return 'protocolo'
  if (m.audioMessage) return 'audio'
  if (m.imageMessage) return 'imagem'
  if (m.videoMessage) return 'video'
  if (m.documentMessage || m.documentWithCaptionMessage) return 'documento'
  if (m.contactMessage || m.contactsArrayMessage) return 'vcard'
  if (typeof m.conversation === 'string' || m.extendedTextMessage) return 'texto'
  if (m.stickerMessage) return 'figurinha'
  return 'outro'
}

/** Nunca salva base64 bruto no banco. */
function semBase64(message: unknown): unknown {
  if (!message || typeof message !== 'object') return message
  const { base64: _descartado, ...resto } = message as Record<string, unknown>
  void _descartado
  return resto
}

export function interpretarEventoEvolution(corpo: unknown): EvolutionWebhookEvent {
  if (!corpo || typeof corpo !== 'object') {
    return { tipo: 'ignorado', motivo: 'corpo vazio ou não-objeto' }
  }

  const raiz = corpo as Record<string, unknown>
  const evento = String(raiz.event ?? '').toLowerCase().replace(/_/g, '.')
  const instancia = String(raiz.instance ?? '').trim()
  const dados = (raiz.data ?? {}) as Record<string, unknown>

  if (!instancia) {
    return { tipo: 'ignorado', motivo: 'instância ausente' }
  }

  if (evento === 'connection.update') {
    return {
      tipo: 'conexao',
      instancia,
      estado: String(dados.state ?? dados.connection ?? 'desconhecido').toLowerCase(),
    }
  }

  if (evento !== 'messages.upsert') {
    return { tipo: 'ignorado', motivo: `evento não tratado: ${evento || '(sem nome)'}` }
  }

  const key = (dados.key ?? {}) as Record<string, unknown>
  const remoteJidPrincipal = typeof key.remoteJid === 'string' ? key.remoteJid.trim() : ''
  if (!remoteJidPrincipal) {
    return { tipo: 'ignorado', motivo: 'mensagem sem remoteJid' }
  }

  // Privacidade em primeiro lugar: descarta grupos, status e canais antes de qualquer processamento.
  if (isGroupOrBroadcastJid(remoteJidPrincipal)) {
    return { tipo: 'ignorado', motivo: 'grupo ou broadcast ignorado' }
  }

  const tipoBruto = tipoBrutoDaMensagem(dados.message)
  if (tipoBruto === 'reacao' || tipoBruto === 'protocolo' || tipoBruto === 'figurinha') {
    return { tipo: 'ignorado', motivo: `tipo não auditável: ${tipoBruto}` }
  }

  const externalId = typeof key.id === 'string' ? key.id.trim() : ''
  if (!externalId) {
    return { tipo: 'ignorado', motivo: 'mensagem sem externalId' }
  }

  const ehLid = isLidJid(remoteJidPrincipal)
  const remoteJidAlternativo = jidAlternativoDe(key)
  const remoteJid = ehLid && remoteJidAlternativo ? remoteJidAlternativo : remoteJidPrincipal
  const phoneE164 = normalizePhoneE164(remoteJid)
  const pushName = typeof dados.pushName === 'string' && dados.pushName.trim() ? dados.pushName.trim() : null
  const fromMe = key.fromMe === true
  const textContent = textoDaMensagem(dados.message)
  const mediaMime = mimeDaMensagem(dados.message)
  const quotedExternalId = quotedStanzaDe(dados)
  const adContext = fromMe ? undefined : extrairOrigemMetaAds(dados)
  const timestampValido = Number.isFinite(Number(dados.messageTimestamp)) && Number(dados.messageTimestamp) > 0

  return {
    tipo: 'mensagem',
    instancia,
    remoteJid,
    ...(ehLid ? { lidJid: remoteJidPrincipal } : {}),
    phoneE164,
    contactName: fromMe ? null : pushName,
    externalId,
    fromMe,
    msgType: tipoBruto,
    textContent,
    mediaMime,
    ...(tipoBruto === 'audio' ? { mediaOrigin: { key: dados.key, message: semBase64(dados.message) } } : {}),
    ...(quotedExternalId ? { quotedExternalId } : {}),
    ...(adContext ? { leadSource: 'meta_ads' as const, adContext } : {}),
    occurredAt: instanteDaMensagem(dados.messageTimestamp),
    timestampValido,
  }
}
