import { createAdminSupabase } from '../lib/supabase.js'
import { transcribePendingAudios } from '../transcription/service.js'

function getArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag)
  return index >= 0 ? process.argv[index + 1] : undefined
}

async function main() {
  const clientSlug = getArg('--client')
  const limit = Number(getArg('--limit') || '25')
  const supabase = createAdminSupabase()

  let clientId: string | undefined
  if (clientSlug) {
    const { data, error } = await supabase
      .from('clients')
      .select('id,name,slug')
      .eq('slug', clientSlug)
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error(`Cliente não encontrado para slug "${clientSlug}".`)
    clientId = String(data.id)
  }

  const summary = await transcribePendingAudios(supabase, { clientId, limit })
  console.log(
    JSON.stringify(
      {
        ok: true,
        clientSlug: clientSlug ?? 'all',
        ...summary,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[transcribe-pending]', err instanceof Error ? err.message : err)
  process.exit(1)
})
