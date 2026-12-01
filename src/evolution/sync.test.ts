import test from 'node:test'
import assert from 'node:assert/strict'
import { syncInstanceMessages } from './sync.js'
import type { WebhookRepository } from './webhook-handler.js'

test('syncInstanceMessages discards groups and blacklisted chats BEFORE fetching messages or persisting', async () => {
  const fetchedJids: string[] = []
  const savedMessages: string[] = []
  let upsertedConvs = 0

  const repo: WebhookRepository = {
    async findInstanceByName() {
      return null
    },
    async updateInstanceConnection() {},
    async listClientBlacklist() {
      return []
    },
    async findConversation() {
      return null
    },
    async upsertConversation() {
      upsertedConvs += 1
      return { id: `conv-${upsertedConvs}` }
    },
    async insertMessageIdempotent(payload) {
      savedMessages.push(payload.external_id)
      return { inserted: true }
    },
  }

  const nowMs = Date.parse('2026-12-01T18:00:00.000Z')
  const stats = await syncInstanceMessages({
    clientId: 'client-1',
    instanceId: 'inst-1',
    instanceName: 'business',
    evoConfig: { baseUrl: 'https://evo.test', apiKey: 'k', instanceName: 'business' },
    blacklist: ['+5562999990000', '+5562988881111'],
    repo,
    sinceMs: nowMs - 7 * 86_400_000,
    maxChats: 50,
    messagesPerChat: 20,
    nowIso: '2026-12-01T18:00:00.000Z',
    checkConnection: async () => ({ connected: true, state: 'open' }),
    fetchChats: async () => [
      // Grupo -> ignorado imediatamente
      { remoteJid: '120363042123@g.us', pushName: 'Grupo Família', updatedAt: '2026-12-01T17:00:00.000Z', lastMessageTimestamp: null },
      // Blacklisted direto (sem 9º dígito, deve casar com +5562999990000) -> nem busca mensagens!
      { remoteJid: '556299990000@s.whatsapp.net', pushName: 'Esposa', updatedAt: '2026-12-01T17:00:00.000Z', lastMessageTimestamp: null },
      // @lid que resolve para blacklisted dentro da mensagem -> bloqueado antes de gravar!
      { remoteJid: '99887766@lid', pushName: 'Sócio', updatedAt: '2026-12-01T17:00:00.000Z', lastMessageTimestamp: null },
      // Lead comercial válido
      { remoteJid: '5562911112222@s.whatsapp.net', pushName: 'João Lead', updatedAt: '2026-12-01T17:30:00.000Z', lastMessageTimestamp: null },
    ],
    fetchMessages: async (_cfg, jid) => {
      fetchedJids.push(jid)
      if (jid === '99887766@lid') {
        return [
          {
            key: { id: 'msg-lid-blacklisted', remoteJid: '99887766@lid', remoteJidAlt: '5562988881111@s.whatsapp.net', fromMe: false },
            message: { conversation: 'Assunto interno do sócio' },
            messageTimestamp: Math.floor(nowMs / 1000) - 600,
          },
        ]
      }
      return [
        {
          key: { id: 'msg-lead-1', remoteJid: jid, fromMe: false },
          pushName: 'João Lead',
          message: { conversation: 'Qual o valor?' },
          messageTimestamp: Math.floor(nowMs / 1000) - 300,
        },
      ]
    },
  })

  assert.equal(stats.chatsSkippedGroupOrBroadcast, 1)
  assert.equal(stats.chatsSkippedBlacklisted, 2)
  assert.equal(fetchedJids.includes('556299990000@s.whatsapp.net'), false)
  assert.equal(fetchedJids.includes('120363042123@g.us'), false)
  assert.equal(stats.conversationsUpserted, 1)
  assert.deepEqual(savedMessages, ['msg-lead-1'])
})

test('syncInstanceMessages merges older companion @lid chat when follow-up outbound occurs inside window', async () => {
  const upsertedMeta: { phone: string | null; source?: string; name: string | null }[] = []

  const repo: WebhookRepository = {
    async findInstanceByName() {
      return null
    },
    async updateInstanceConnection() {},
    async listClientBlacklist() {
      return []
    },
    async findConversation() {
      return null
    },
    async upsertConversation(payload) {
      upsertedMeta.push({
        phone: payload.phone_e164,
        source: payload.lead_source,
        name: payload.contact_name,
      })
      return { id: 'conv-merged' }
    },
    async insertMessageIdempotent() {
      return { inserted: true }
    },
  }

  const nowMs = Date.parse('2026-12-01T18:00:00.000Z')
  const stats = await syncInstanceMessages({
    clientId: 'client-1',
    instanceId: 'inst-1',
    instanceName: 'business',
    evoConfig: { baseUrl: 'https://evo.test', apiKey: 'k', instanceName: 'business' },
    blacklist: [],
    repo,
    sinceMs: nowMs - 3 * 86_400_000,
    maxChats: 50,
    messagesPerChat: 20,
    nowIso: '2026-12-01T18:00:00.000Z',
    checkConnection: async () => ({ connected: true, state: 'open' }),
    fetchChats: async () => [
      // Saída de follow-up dentro dos últimos 3 dias
      {
        remoteJid: '556291607444@s.whatsapp.net',
        pushName: null,
        updatedAt: '2026-11-30T21:18:23.000Z',
        lastMessageTimestamp: null,
      },
      // Entrada original no @lid há 10 dias (fora da janela, mas pareada por remoteJidAlt!)
      {
        remoteJid: '777888999@lid',
        remoteJidAlt: '556291607444@s.whatsapp.net',
        pushName: 'Raimunda',
        updatedAt: '2026-11-20T15:00:00.000Z',
        lastMessageTimestamp: null,
      },
    ],
    fetchMessages: async (_cfg, jid) => {
      if (jid === '777888999@lid') {
        return [
          {
            key: { id: 'msg-in-old', remoteJid: jid, remoteJidAlt: '556291607444@s.whatsapp.net', fromMe: false },
            pushName: 'Raimunda',
            message: { conversation: 'Quero saber da aula' },
            contextInfo: { externalAdReply: { sourceType: 'ad', title: 'Sher' } },
            messageTimestamp: Math.floor(Date.parse('2026-11-20T15:00:00.000Z') / 1000),
          },
        ]
      }
      return [
        {
          key: { id: 'msg-out-fu', remoteJid: jid, fromMe: true },
          message: { conversation: 'Oi Raimunda! Passando para lembrar...' },
          messageTimestamp: Math.floor(Date.parse('2026-11-30T21:18:23.000Z') / 1000),
        },
      ]
    },
  })

  assert.equal(stats.chatsInWindow, 2)
  assert.equal(upsertedMeta.some(m => m.source === 'meta_ads' && m.name === 'Raimunda'), true)
})
