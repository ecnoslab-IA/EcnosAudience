import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createAdminSupabase } from '../lib/supabase.js'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 ? process.argv[idx + 1] : undefined
}

type FollowupInputItem = {
  conversationId: string
  contactName?: string
  temperature: 'quente' | 'morno'
  contextSummary: string
  suggestedMessage: string
  waLink: string
}

type FollowupInput = {
  batchDate?: string
  items: FollowupInputItem[]
}

function renderFollowupMarkdown(clientName: string, batchDate: string, items: FollowupInputItem[]): string {
  const lines: string[] = [
    `# Fila de Follow-up — ${clientName} (${batchDate})`,
    '',
    `> **Modo 100% passivo:** revise os itens abaixo e envie manualmente pelo WhatsApp da equipe.`,
    `> Total de oportunidades: **${items.length}** (${items.filter(i => i.temperature === 'quente').length} quentes, ${items.filter(i => i.temperature === 'morno').length} mornos)`,
    '',
  ]

  items.forEach((item, idx) => {
    const badge = item.temperature === 'quente' ? '🔥 QUENTE' : '🟡 MORNO'
    lines.push(`## ${idx + 1}. ${item.contactName || 'Contato'} — ${badge}`)
    lines.push(`- **Link direto:** ${item.waLink}`)
    lines.push(`- **Contexto:** ${item.contextSummary}`)
    lines.push(`- **Mensagem pronta para copiar:**`)
    lines.push('')
    lines.push('```text')
    lines.push(item.suggestedMessage.trim())
    lines.push('```')
    lines.push('')
  })

  return lines.join('\n')
}

async function main() {
  const clientSlug = getArg('--client')
  const filePath = getArg('--file')
  const outPath = getArg('--out') || path.join('outputs', `${clientSlug ?? 'client'}-fila-followup.md`)

  if (!clientSlug || !filePath) {
    throw new Error('Uso: npm run publish:followup -- --client <slug> --file <followup-input.json> [--out outputs/fila.md]')
  }

  const raw = await readFile(filePath, 'utf8')
  const payload = JSON.parse(raw) as FollowupInput
  const items = payload.items ?? []
  const batchDate = payload.batchDate || new Date().toISOString().slice(0, 10)

  const supabase = createAdminSupabase()
  const { data: client, error: clientErr } = await supabase
    .from('clients')
    .select('id,slug,name')
    .eq('slug', clientSlug)
    .maybeSingle()

  if (clientErr) throw clientErr
  if (!client) throw new Error(`Cliente "${clientSlug}" não encontrado.`)

  if (items.length === 0) {
    console.log(JSON.stringify({ ok: true, clientSlug, skipped: true, reason: 'sem_itens_para_followup' }, null, 2))
    return
  }

  // Cria lote em status 'rascunho' para curadoria humana (nunca dispara automaticamente)
  const { data: batch, error: batchErr } = await supabase
    .from('followup_batches')
    .insert({
      client_id: client.id,
      batch_date: batchDate,
      status: 'rascunho',
      summary_metrics: {
        totalSuggested: items.length,
        hotCount: items.filter(i => i.temperature === 'quente').length,
        warmCount: items.filter(i => i.temperature === 'morno').length,
      },
    })
    .select('id')
    .single()

  if (batchErr) throw batchErr

  const rows = items.map(item => ({
    batch_id: batch.id,
    client_id: client.id,
    conversation_id: item.conversationId,
    temperature: item.temperature,
    context_summary: item.contextSummary,
    suggested_message: item.suggestedMessage,
    wa_link: item.waLink,
  }))

  const { error: itemsErr } = await supabase.from('followup_items').insert(rows)
  if (itemsErr) throw itemsErr

  const markdown = renderFollowupMarkdown(String(client.name), batchDate, items)
  await mkdir(path.dirname(outPath), { recursive: true })
  await writeFile(outPath, markdown, 'utf8')

  console.log(
    JSON.stringify(
      {
        ok: true,
        clientSlug,
        batchId: batch.id,
        batchDate,
        status: 'rascunho',
        itemsSaved: rows.length,
        markdownPath: outPath,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[publish-followup]', err instanceof Error ? err.message : err)
  process.exit(1)
})
