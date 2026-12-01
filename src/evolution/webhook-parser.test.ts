import test from 'node:test'
import assert from 'node:assert/strict'
import { interpretarEventoEvolution, segredoConfere } from './webhook-parser.js'

test('segredoConfere compares secrets in constant time', () => {
  assert.equal(segredoConfere('abc123', 'abc123'), true)
  assert.equal(segredoConfere('abc124', 'abc123'), false)
  assert.equal(segredoConfere('abc12', 'abc123'), false)
  assert.equal(segredoConfere(null, 'abc123'), false)
})

test('interpretarEventoEvolution discards groups, broadcasts and reactions before persistence', () => {
  const groupEvt = interpretarEventoEvolution({
    event: 'messages.upsert',
    instance: 'clinica-a',
    data: {
      key: { id: 'm1', remoteJid: '120363042123456789@g.us', fromMe: false },
      message: { conversation: 'Oi grupo' },
    },
  })
  assert.equal(groupEvt.tipo, 'ignorado')

  const statusEvt = interpretarEventoEvolution({
    event: 'messages.upsert',
    instance: 'clinica-a',
    data: {
      key: { id: 'm2', remoteJid: 'status@broadcast', fromMe: false },
      message: { conversation: 'Status' },
    },
  })
  assert.equal(statusEvt.tipo, 'ignorado')

  const reactionEvt = interpretarEventoEvolution({
    event: 'messages.upsert',
    instance: 'clinica-a',
    data: {
      key: { id: 'm3', remoteJid: '5511999998888@s.whatsapp.net', fromMe: false },
      message: { reactionMessage: { text: '👍' } },
    },
  })
  assert.equal(reactionEvt.tipo, 'ignorado')
})

test('interpretarEventoEvolution resolves @lid with remoteJidAlt and strips base64 from audio mediaOrigin', () => {
  const evt = interpretarEventoEvolution({
    event: 'MESSAGES_UPSERT',
    instance: 'clinica-a',
    data: {
      pushName: 'Maria Silva',
      messageTimestamp: '1764500000',
      key: {
        id: 'MSG-AUDIO-1',
        remoteJid: '12345678901234@lid',
        remoteJidAlt: '5511988887777@s.whatsapp.net',
        fromMe: false,
      },
      message: {
        base64: 'SHOULD_NOT_BE_STORED',
        audioMessage: { mimetype: 'audio/ogg; codecs=opus' },
      },
    },
  })

  assert.equal(evt.tipo, 'mensagem')
  if (evt.tipo === 'mensagem') {
    assert.equal(evt.remoteJid, '5511988887777@s.whatsapp.net')
    assert.equal(evt.lidJid, '12345678901234@lid')
    assert.equal(evt.phoneE164, '+5511988887777')
    assert.equal(evt.contactName, 'Maria Silva')
    assert.equal(evt.msgType, 'audio')
    assert.equal(evt.mediaMime, 'audio/ogg; codecs=opus')
    assert.ok(evt.mediaOrigin)
    assert.equal('base64' in (evt.mediaOrigin.message as Record<string, unknown>), false)
  }
})

test('interpretarEventoEvolution parses connection.update events', () => {
  const evt = interpretarEventoEvolution({
    event: 'connection.update',
    instance: 'clinica-a',
    data: { state: 'close' },
  })
  assert.deepEqual(evt, { tipo: 'conexao', instancia: 'clinica-a', estado: 'close' })
})

test('interpretarEventoEvolution detects Meta Ads CTWA attribution on inbound messages', () => {
  const evt = interpretarEventoEvolution({
    event: 'messages.upsert',
    instance: 'business',
    data: {
      pushName: 'Carlos Ads',
      messageTimestamp: '1764500000',
      key: { id: 'm-ads-1', remoteJid: '5562988887777@s.whatsapp.net', fromMe: false },
      message: {
        extendedTextMessage: {
          text: 'Olá, vi o anúncio e quero saber mais',
          contextInfo: {
            conversionSource: 'FB_Ads',
            externalAdReply: {
              sourceType: 'ad',
              sourceId: '12021234567890',
              sourceUrl: 'https://fb.me/abc123',
              title: 'Campanha Diagnóstico Comercial',
              ctwaClid: 'ctwa-xyz-999',
            },
          },
        },
      },
    },
  })

  assert.equal(evt.tipo, 'mensagem')
  if (evt.tipo === 'mensagem') {
    assert.equal(evt.leadSource, 'meta_ads')
    assert.equal(evt.adContext?.title, 'Campanha Diagnóstico Comercial')
    assert.equal(evt.adContext?.ctwaClid, 'ctwa-xyz-999')
  }
})
