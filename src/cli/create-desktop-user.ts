import { createAdminSupabase } from '../lib/supabase.js'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 ? process.argv[idx + 1] : undefined
}

async function main() {
  const email = getArg('--email')?.trim()
  const password = getArg('--password')
  const role = (getArg('--role') ?? 'client') as 'admin' | 'client'
  const clientSlug = getArg('--client')?.trim()
  const fullName = getArg('--name')?.trim() || null

  if (!email || !password || !['admin', 'client'].includes(role)) {
    throw new Error(
      'Uso: npm run user:create -- --email <email> --password <senha> --role <admin|client> [--client <slug>] [--name "Nome"]',
    )
  }
  if (role === 'client' && !clientSlug) {
    throw new Error('Para --role client, informe --client <slug>.')
  }

  const supabase = createAdminSupabase()

  let clientId: string | null = null
  if (clientSlug) {
    const { data: client, error: cErr } = await supabase
      .from('clients')
      .select('id,slug')
      .eq('slug', clientSlug)
      .maybeSingle()
    if (cErr) throw cErr
    if (!client) throw new Error(`Cliente "${clientSlug}" não encontrado.`)
    clientId = String(client.id)
  }

  // Cria ou reutiliza usuário no Supabase Auth (já confirmado)
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 200 })
  if (listErr) throw listErr
  let userId = listData.users.find(u => u.email?.toLowerCase() === email.toLowerCase())?.id

  if (!userId) {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (createErr) throw createErr
    userId = created.user.id
  }

  const { error: memErr } = await supabase.from('client_users').upsert(
    {
      user_id: userId,
      client_id: clientId,
      role,
      full_name: fullName,
    },
    { onConflict: 'user_id,client_id' },
  )
  if (memErr) throw memErr

  console.log(
    JSON.stringify(
      {
        ok: true,
        userId,
        email,
        role,
        clientSlug: clientSlug ?? null,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[create-desktop-user]', err instanceof Error ? err.message : err)
  process.exit(1)
})
