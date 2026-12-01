import http from 'node:http'
import { pathToFileURL } from 'node:url'
import { createAdminSupabase } from './lib/supabase.js'
import {
  createSupabaseWebhookRepository,
  handleEvolutionWebhook,
} from './evolution/webhook-handler.js'
import { WEBHOOK_SECRET_HEADER } from './evolution/webhook-parser.js'

const MAX_BODY_BYTES = 2 * 1024 * 1024 // 2 MB

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw)
}

export function startServer(port = Number(process.env.PORT || 3090)): http.Server {
  const supabase = createAdminSupabase()
  const repo = createSupabaseWebhookRepository(supabase)

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true, service: 'ecnos-audience', mode: 'passive' })
    }

    if (req.method === 'POST' && url.pathname === '/webhooks/evolution') {
      try {
        const body = await readJsonBody(req)
        const rawHeader = req.headers[WEBHOOK_SECRET_HEADER]
        const secretHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader

        const result = await handleEvolutionWebhook({
          body,
          secretHeader,
          repo,
        })
        return sendJson(res, result.httpStatus, result)
      } catch (err) {
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
          return sendJson(res, 413, { ok: false, error: 'Payload excede limite de 2MB' })
        }
        if (err instanceof SyntaxError) {
          return sendJson(res, 400, { ok: false, error: 'JSON inválido' })
        }
        console.error('[WEBHOOK_ERROR]', err instanceof Error ? err.message : err)
        return sendJson(res, 500, { ok: false, error: 'Erro interno ao processar webhook' })
      }
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' })
  })

  server.listen(port, () => {
    console.log(`[ecnos-audience] Webhook passivo escutando na porta ${port}`)
  })

  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer()
}
