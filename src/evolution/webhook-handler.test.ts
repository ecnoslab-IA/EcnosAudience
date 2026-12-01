import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  handleEvolutionWebhook,
  type InstanceRecord,
  type WebhookRepository,
} from './webhook-handler.js'

function createFakeRepo(options: {
  instance?: InstanceRecord | null
  blacklist?: string[]
}) {
  const calls = {
    upsertConversation: 0,
    insertMessage: 0,
    updateConnection: 0,
  }

  const repo: WebhookRepository = {
    async findInstanceByName() {
      return options.instance ?? null
    },
    async updateInstanceConnection() {
      calls.updateConnection += 1
    },
    async listClientBlacklist() {
      return options.blacklist ?? []
    },
    async findConversation() {
      return null
    },
    async upsertConversation() {
      calls.upsertConversation += 1
      return { id: 'conv-1' }
    },
    async insertMessageIdempotent() {
      calls.insertMessage += 1
      return { inserted: true }
    },
  }

  return { repo, calls }
}

const SAMPLE_INSTANCE: InstanceRecord = {
  id: 'inst-1',
  client_id: 'client-1',
  instance_name: 'clinica-a',
  webhook_secret: 'segredo-super-forte',
  connection_status: 'open',
}

test('handleEvolutionWebhook rejects invalid webhook secret with 401 and writes nothing', async () => {
  const { repo, calls } = createFakeRepo({ instance: SAMPLE_INSTANCE })
  const res = await handleEvolutionWebhook({
    secretHeader: 'segredo-errado',
    repo,
    body: {
      event: 'messages.upsert',
      instance: 'clinica-a',
      data: {
        key: { id: 'm1', remoteJid: '5511999998888@s.whatsapp.net', fromMe: false },
        message: { conversation: 'Olá' },
      },
    },
  })

  assert.equal(res.httpStatus, 401)
  assert.equal(calls.upsertConversation, 0)
  assert.equal(calls.insertMessage, 0)
})

test('handleEvolutionWebhook drops blacklisted numbers BEFORE persisting conversation or message', async () => {
  const { repo, calls } = createFakeRepo({
    instance: SAMPLE_INSTANCE,
    blacklist: ['+5511999998888'], // com 9º dígito
  })

  const res = await handleEvolutionWebhook({
    secretHeader: 'segredo-super-forte',
    repo,
    body: {
      event: 'messages.upsert',
      instance: 'clinica-a',
      data: {
        // Chega sem o 9º dígito -> ainda deve bloquear antes de gravar!
        key: { id: 'm-privado', remoteJid: '551199998888@s.whatsapp.net', fromMe: false },
        message: { conversation: 'Mensagem pessoal da família' },
      },
    },
  })

  assert.deepEqual(res, { httpStatus: 200, action: 'ignored', reason: 'blacklisted' })
  assert.equal(calls.upsertConversation, 0)
  assert.equal(calls.insertMessage, 0)
})

test('handleEvolutionWebhook alerts operator when instance disconnects', async () => {
  const { repo, calls } = createFakeRepo({ instance: SAMPLE_INSTANCE })
  const alerts: string[] = []

  const res = await handleEvolutionWebhook({
    secretHeader: 'segredo-super-forte',
    repo,
    notifyDisconnect: async alert => {
      alerts.push(`${alert.instanceName}:${alert.newState}`)
    },
    body: {
      event: 'connection.update',
      instance: 'clinica-a',
      data: { state: 'close' },
    },
  })

  assert.equal(res.httpStatus, 200)
  assert.equal(res.action, 'connection_updated')
  if (res.action === 'connection_updated') {
    assert.equal(res.alerted, true)
  }
  assert.equal(calls.updateConnection, 1)
  assert.deepEqual(alerts, ['clinica-a:close'])
})

test('GUARDRAIL: codebase must remain 100% passive (no Evolution send endpoints in src/)', async () => {
  async function walk(dir: string): Promise<string[]> {
    const entries = await readdir(dir, { withFileTypes: true })
    const files: string[] = []
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        files.push(...(await walk(full)))
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
        files.push(full)
      }
    }
    return files
  }

  const srcFiles = await walk(path.resolve(process.cwd(), 'src'))
  for (const file of srcFiles) {
    const content = await readFile(file, 'utf8')
    assert.equal(
      /\/message\/send/i.test(content),
      false,
      `Rota proibida de envio encontrada em ${file}`,
    )
  }
})
