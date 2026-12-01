import { createAdminSupabase } from '../lib/supabase.js'

async function main() {
  const supabase = createAdminSupabase()
  const includeAll = process.argv.includes('--all')

  let query = supabase
    .from('clients')
    .select('id,name,slug,status,whatsapp_instances(id,instance_name,connection_status,last_seen_at)')
    .order('created_at', { ascending: true })

  if (!includeAll) {
    query = query.in('status', ['sprint', 'active'])
  }

  const { data, error } = await query
  if (error) throw error

  console.log(
    JSON.stringify(
      {
        ok: true,
        total: (data ?? []).length,
        clients: data ?? [],
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[list-clients]', err instanceof Error ? err.message : err)
  process.exit(1)
})
