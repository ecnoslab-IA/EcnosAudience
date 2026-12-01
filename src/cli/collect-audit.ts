import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createAdminSupabase } from '../lib/supabase.js'
import { collectClientAuditData } from '../collector/collect-client.js'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 ? process.argv[idx + 1] : undefined
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag)
}

async function main() {
  const clientSlug = getArg('--client')
  if (!clientSlug) {
    throw new Error('Uso: npm run collect -- --client <slug> [--days 7] [--out outputs/audit.json] [--force]')
  }

  const days = Number(getArg('--days') || '3')
  const outPath = getArg('--out') || path.join('outputs', `${clientSlug}-audit.json`)
  const force = hasFlag('--force')
  const skipEvolution = hasFlag('--skip-evolution')
  const skipTranscribe = hasFlag('--skip-transcribe')

  const supabase = createAdminSupabase()
  const payload = await collectClientAuditData(supabase, {
    clientSlug,
    days,
    force,
    skipEvolution,
    skipTranscribe,
  })

  await mkdir(path.dirname(outPath), { recursive: true })
  await writeFile(outPath, JSON.stringify(payload, null, 2), 'utf8')

  console.log(
    JSON.stringify(
      {
        ok: true,
        outPath,
        clientSlug: payload.client.slug,
        shouldAudit: payload.shouldAudit,
        skipReason: payload.skipReason,
        conversationsWithNewActivity: payload.conversationsWithNewActivity,
        totalConversationsCollected: payload.conversations.length,
        conversationMetrics: payload.conversationMetrics,
        executionAudit: payload.executionAudit.overall,
        updatedFollowupItems: payload.executionAudit.updatedItemsCount,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[collect-audit]', err instanceof Error ? err.message : err)
  process.exit(1)
})
