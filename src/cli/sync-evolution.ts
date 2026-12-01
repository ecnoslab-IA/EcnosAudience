import { createAdminSupabase } from '../lib/supabase.js'
import { syncClientFromEvolution } from '../evolution/sync.js'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 ? process.argv[idx + 1] : undefined
}

async function main() {
  const clientSlug = getArg('--client')
  if (!clientSlug) {
    throw new Error('Uso: npm run sync -- --client <slug> [--days 7] [--max-chats 100] [--messages-per-chat 30]')
  }

  const days = Number(getArg('--days') || '3')
  const maxChats = Number(getArg('--max-chats') || '100')
  const messagesPerChat = Number(getArg('--messages-per-chat') || '30')

  const supabase = createAdminSupabase()
  const summary = await syncClientFromEvolution(supabase, {
    clientSlug,
    days,
    maxChats,
    messagesPerChat,
  })

  console.log(JSON.stringify({ ok: true, ...summary }, null, 2))
}

main().catch(err => {
  console.error('[sync-evolution]', err instanceof Error ? err.message : err)
  process.exit(1)
})
