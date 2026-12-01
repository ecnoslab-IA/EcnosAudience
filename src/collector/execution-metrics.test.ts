import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeBrtCivilWindowStart,
  computeConversationMetrics,
  computeDailyEntriesBrt,
  didConversationFlow,
  evaluateFollowupExecution,
  resolveAcquisitionChannel,
  type DeliveredFollowupItem,
  type MinimalMessage,
} from './execution-metrics.js'

test('evaluateFollowupExecution computes execution rate and reengagement accurately', () => {
  const deliveredAt = '2026-12-01T11:00:00.000Z'
  const items: DeliveredFollowupItem[] = [
    // Executado e reengajado
    {
      id: 'item-1',
      batchId: 'batch-1',
      conversationId: 'conv-1',
      deliveredAt,
      executed: false,
      executedAt: null,
      reengaged: false,
      reengagedAt: null,
      recoveredValueCents: 250_000,
    },
    // Executado, mas lead não respondeu
    {
      id: 'item-2',
      batchId: 'batch-1',
      conversationId: 'conv-2',
      deliveredAt,
      executed: false,
      executedAt: null,
      reengaged: false,
      reengagedAt: null,
      recoveredValueCents: null,
    },
    // Não executado (só houve mensagem ANTES da entrega e inbound do lead depois)
    {
      id: 'item-3',
      batchId: 'batch-1',
      conversationId: 'conv-3',
      deliveredAt,
      executed: false,
      executedAt: null,
      reengaged: false,
      reengagedAt: null,
      recoveredValueCents: null,
    },
  ]

  const messages: MinimalMessage[] = [
    // conv-1: vendedor envia às 12h, lead responde às 13h
    { conversationId: 'conv-1', fromMe: true, occurredAt: '2026-12-01T12:00:00.000Z' },
    { conversationId: 'conv-1', fromMe: false, occurredAt: '2026-12-01T13:00:00.000Z' },
    // conv-2: vendedor envia às 12:30, sem retorno
    { conversationId: 'conv-2', fromMe: true, occurredAt: '2026-12-01T12:30:00.000Z' },
    // conv-3: vendedor enviou ANTES da entrega (10h) -> não conta como execução
    { conversationId: 'conv-3', fromMe: true, occurredAt: '2026-12-01T10:00:00.000Z' },
    { conversationId: 'conv-3', fromMe: false, occurredAt: '2026-12-01T14:00:00.000Z' },
  ]

  const result = evaluateFollowupExecution(items, messages)

  assert.equal(result.overall.totalSuggested, 3)
  assert.equal(result.overall.totalExecuted, 2)
  assert.equal(result.overall.totalPendingExecution, 1)
  assert.equal(result.overall.executionRate, 66.67)
  assert.equal(result.overall.totalReengaged, 1)
  assert.equal(result.overall.reengagementRate, 50)
  assert.equal(result.overall.recoveredValueCents, 250_000)
  assert.equal(result.updates.length, 2)
  assert.equal(result.updates[0]?.id, 'item-1')
  assert.equal(result.updates[0]?.reengaged, true)
  assert.equal(result.updates[1]?.id, 'item-2')
  assert.equal(result.updates[1]?.executed, true)
  assert.equal(result.updates[1]?.reengaged, false)
})

test('computeConversationMetrics calculates average first response and stale 24h leads', () => {
  const now = new Date('2026-12-02T15:00:00.000Z')
  const metrics = computeConversationMetrics(
    [
      {
        firstInboundAt: '2026-12-01T10:00:00.000Z',
        firstResponseAt: '2026-12-01T10:30:00.000Z', // 30 min
        lastInboundAt: '2026-12-01T10:00:00.000Z',
        lastOutboundAt: '2026-12-01T10:30:00.000Z',
        contactStatus: 'ativo',
      },
      {
        firstInboundAt: '2026-12-01T12:00:00.000Z',
        firstResponseAt: null,
        lastInboundAt: '2026-12-01T12:00:00.000Z', // 27h sem resposta
        lastOutboundAt: null,
        contactStatus: 'ativo',
      },
      {
        firstInboundAt: '2026-12-02T10:00:00.000Z',
        firstResponseAt: '2026-12-02T11:00:00.000Z', // 60 min
        lastInboundAt: '2026-12-02T14:00:00.000Z', // 1h sem resposta (não é >= 24h)
        lastOutboundAt: '2026-12-02T11:00:00.000Z',
        contactStatus: 'ativo',
      },
      {
        firstInboundAt: '2026-12-01T08:00:00.000Z',
        firstResponseAt: null,
        lastInboundAt: '2026-12-01T08:00:00.000Z',
        lastOutboundAt: null,
        contactStatus: 'nao_contatar', // ignorado nos sem resposta
      },
    ],
    now,
  )

  assert.equal(metrics.totalConversations, 4)
  assert.equal(metrics.avgFirstResponseMinutes, 45)
  assert.equal(metrics.unansweredCount, 2)
  assert.equal(metrics.staleLeads24hCount, 1)
})

test('computeBrtCivilWindowStart maps Wed 23:00 BRT to Mon 00:00 BRT and Sat 23:00 BRT to Thu 00:00 BRT', () => {
  // Quarta-feira 2026-12-02 23:00:00-03:00 -> Segunda 2026-11-30 00:00:00-03:00 (03:00Z)
  const wedNight = new Date('2026-12-02T23:00:00-03:00')
  assert.equal(computeBrtCivilWindowStart(wedNight, 3).toISOString(), '2026-11-30T03:00:00.000Z')

  // Sábado 2026-12-05 23:00:00-03:00 -> Quinta 2026-12-03 00:00:00-03:00 (03:00Z)
  const satNight = new Date('2026-12-05T23:00:00-03:00')
  assert.equal(computeBrtCivilWindowStart(satNight, 3).toISOString(), '2026-12-03T03:00:00.000Z')
})

test('resolveAcquisitionChannel distinguishes Instagram Ads, Facebook Ads, and Organic', () => {
  assert.equal(
    resolveAcquisitionChannel('meta_ads', { sourceUrl: 'https://www.instagram.com/p/DgG9Bf3MVGC/' }),
    'instagram_ads',
  )
  assert.equal(
    resolveAcquisitionChannel('meta_ads', { sourceUrl: 'https://fb.me/6R2nQl1aK' }),
    'facebook_ads',
  )
  assert.equal(resolveAcquisitionChannel('organico', null), 'organico')
})

test('didConversationFlow detects real two-way dialogue beyond 1st greeting', () => {
  assert.equal(didConversationFlow([{ fromMe: false }, { fromMe: true }]), false)
  assert.equal(didConversationFlow([{ fromMe: false }, { fromMe: false }, { fromMe: true }]), true)
  assert.equal(didConversationFlow([{ fromMe: false }, { fromMe: true }, { fromMe: false }]), true)
})

test('computeDailyEntriesBrt groups stacked entries by BRT civil date', () => {
  const since = new Date('2026-11-30T03:00:00.000Z') // 30/11 00:00 BRT
  const now = new Date('2026-12-02T23:00:00-03:00') // 02/12 23:00 BRT
  const daily = computeDailyEntriesBrt(
    [
      { entryAt: '2026-11-30T14:00:00-03:00', channel: 'instagram_ads' },
      { entryAt: '2026-11-30T18:00:00-03:00', channel: 'facebook_ads' },
      { entryAt: '2026-12-02T09:00:00-03:00', channel: 'organico' },
    ],
    since,
    now,
  )

  assert.equal(daily.length, 3)
  assert.deepEqual(
    daily.map(d => ({ label: d.label, ig: d.instagramAds, fb: d.facebookAds, org: d.organic, total: d.total })),
    [
      { label: '30/11', ig: 1, fb: 1, org: 0, total: 2 },
      { label: '01/12', ig: 0, fb: 0, org: 0, total: 0 },
      { label: '02/12', ig: 0, fb: 0, org: 1, total: 1 },
    ],
  )
})
