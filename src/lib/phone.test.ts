import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildWaLink,
  isGroupOrBroadcastJid,
  isPhoneBlacklisted,
  normalizePhoneE164,
} from './phone.js'

test('normalizePhoneE164 normalizes BR and international numbers and rejects groups/lids', () => {
  assert.equal(normalizePhoneE164('5511999998888@s.whatsapp.net'), '+5511999998888')
  assert.equal(normalizePhoneE164('11999998888'), '+5511999998888')
  assert.equal(normalizePhoneE164('+1 (415) 555-2671'), '+14155552671')
  assert.equal(normalizePhoneE164('120363042123456789@g.us'), null)
  assert.equal(normalizePhoneE164('998877665544@lid'), null)
  assert.equal(normalizePhoneE164('status@broadcast'), null)
})

test('isGroupOrBroadcastJid detects groups, status and newsletters', () => {
  assert.equal(isGroupOrBroadcastJid('120363042123456789@g.us'), true)
  assert.equal(isGroupOrBroadcastJid('status@broadcast'), true)
  assert.equal(isGroupOrBroadcastJid('12345@newsletter'), true)
  assert.equal(isGroupOrBroadcastJid('5511999998888@s.whatsapp.net'), false)
})

test('isPhoneBlacklisted matches exact and BR 9th digit variants', () => {
  const blacklist = ['+5511999998888', '+552188887777']
  assert.equal(isPhoneBlacklisted('+5511999998888', blacklist), true)
  // Sem o 9º dígito -> ainda bloqueia!
  assert.equal(isPhoneBlacklisted('+551199998888', blacklist), true)
  // Com o 9º dígito quando cadastrado sem -> ainda bloqueia!
  assert.equal(isPhoneBlacklisted('+5521988887777', blacklist), true)
  assert.equal(isPhoneBlacklisted('+5511912345678', blacklist), false)
})

test('buildWaLink returns clean wa.me link', () => {
  assert.equal(buildWaLink('+5511999998888'), 'https://wa.me/5511999998888')
  assert.equal(buildWaLink(null), null)
})
