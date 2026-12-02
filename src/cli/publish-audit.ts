import { readFile } from 'node:fs/promises'
import { createAdminSupabase } from '../lib/supabase.js'

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 ? process.argv[idx + 1] : undefined
}

type AuditInput = {
  period_type: 'diario' | 'semanal' | 'sprint'
  period_start: string
  period_end: string
  metrics?: Record<string, unknown>
  objections?: unknown[]
  highlights?: Record<string, unknown>
  markdown_content: string
  conversationUpdates?: {
    conversationId: string
    isCommercialLead?: boolean
    temperature?: 'quente' | 'morno' | 'frio' | 'descartado'
    funnelStage?: string
    contactStatus?: 'ativo' | 'pausa' | 'nao_contatar' | 'encerrado'
  }[]
  recommendations?: {
    slugKey: string
    category: 'script' | 'gargalo' | 'abordagem' | 'tempo_resposta' | 'qualificacao' | 'fechamento' | 'outro'
    title: string
    recommendation: string
    status?: 'pendente' | 'em_observacao' | 'aplicada' | 'ignorada' | 'resolvida'
    evidenceNotes?: string
  }[]
}

function normalizeAndValidateExecutiveReport(
  highlights: Record<string, unknown> | undefined,
): { normalizedHighlights: Record<string, unknown>; warnings: string[] } {
  const base = highlights && typeof highlights === 'object' ? { ...highlights } : {}
  const warnings: string[] = []
  const rawEr = base.executiveReport
  if (!rawEr || typeof rawEr !== 'object') {
    return { normalizedHighlights: base, warnings }
  }

  const er = { ...(rawEr as Record<string, unknown>) }

  if (er.kpis && typeof er.kpis === 'object') {
    const kpis = { ...(er.kpis as Record<string, unknown>) }
    if (kpis.qualifiedIntentCount !== undefined && kpis.showedInterestCount === undefined) {
      kpis.showedInterestCount = kpis.qualifiedIntentCount
    } else if (kpis.showedInterestCount !== undefined && kpis.qualifiedIntentCount === undefined) {
      kpis.qualifiedIntentCount = kpis.showedInterestCount
    }

    if (kpis.qualifiedIntentDetail !== undefined && kpis.showedInterestDetail === undefined) {
      kpis.showedInterestDetail = kpis.qualifiedIntentDetail
    } else if (kpis.showedInterestDetail !== undefined && kpis.qualifiedIntentDetail === undefined) {
      kpis.qualifiedIntentDetail = kpis.showedInterestDetail
    }

    er.kpis = kpis
  }

  if (Array.isArray(er.funnel)) {
    const steps = [...er.funnel]
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .sort((a, b) => Number(a.step ?? 0) - Number(b.step ?? 0))

    for (let i = 1; i < steps.length; i += 1) {
      const prev = Number(steps[i - 1]?.count ?? 0)
      const curr = Number(steps[i]?.count ?? 0)
      if (Number.isFinite(prev) && Number.isFinite(curr) && curr > prev) {
        warnings.push(
          `Funil não monotônico: etapa ${String(steps[i]?.step ?? i + 1)} (${curr}) maior que etapa ${String(steps[i - 1]?.step ?? i)} (${prev}).`,
        )
      }
    }
  }

  if (Array.isArray(er.leadDetails)) {
    const legacyStages = er.leadDetails.filter(
      (lead): lead is Record<string, unknown> =>
        Boolean(
          lead &&
            typeof lead === 'object' &&
            typeof (lead as Record<string, unknown>).funnelStage === 'string' &&
            /teve\s+interesse/i.test(String((lead as Record<string, unknown>).funnelStage)),
        ),
    )
    if (legacyStages.length > 0) {
      warnings.push(
        `${legacyStages.length} lead(s) em leadDetails ainda usam rótulo legado "Teve interesse"; prefira "2. Tirou dúvidas" ou "3. Intenção de agendar / contratar".`,
      )
    }
  }

  base.executiveReport = er
  return { normalizedHighlights: base, warnings }
}

async function main() {
  const clientSlug = getArg('--client')
  const filePath = getArg('--file')
  const replaceLatest = process.argv.includes('--replace-latest')
  if (!clientSlug || !filePath) {
    throw new Error('Uso: npm run publish:audit -- --client <slug> --file <audit-result.json> [--replace-latest]')
  }

  const raw = await readFile(filePath, 'utf8')
  const payload = JSON.parse(raw) as AuditInput
  const { normalizedHighlights, warnings } = normalizeAndValidateExecutiveReport(payload.highlights)

  const supabase = createAdminSupabase()
  const { data: client, error: clientErr } = await supabase
    .from('clients')
    .select('id,slug,name')
    .eq('slug', clientSlug)
    .maybeSingle()

  if (clientErr) throw clientErr
  if (!client) throw new Error(`Cliente "${clientSlug}" não encontrado.`)

  // Atualiza classificações das conversas estritamente filtradas por client_id
  let updatedConversations = 0
  for (const upd of payload.conversationUpdates ?? []) {
    const patch: Record<string, unknown> = {}
    if (typeof upd.isCommercialLead === 'boolean') patch.is_commercial_lead = upd.isCommercialLead
    if (upd.temperature) patch.temperature = upd.temperature
    if (upd.funnelStage) patch.funnel_stage = upd.funnelStage
    if (upd.contactStatus) patch.contact_status = upd.contactStatus
    if (Object.keys(patch).length === 0) continue

    const { error } = await supabase
      .from('conversations')
      .update(patch)
      .eq('id', upd.conversationId)
      .eq('client_id', client.id)
    if (error) throw error
    updatedConversations += 1
  }

  let report: { id: string; created_at: string } | null = null
  let mode: 'updated' | 'inserted' = 'inserted'

  if (replaceLatest) {
    const { data: existingReport, error: findErr } = await supabase
      .from('audit_reports')
      .select('id')
      .eq('client_id', client.id)
      .eq('period_start', payload.period_start)
      .eq('period_end', payload.period_end)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (findErr) throw findErr

    if (existingReport) {
      const { data: updatedReport, error: updErr } = await supabase
        .from('audit_reports')
        .update({
          period_type: payload.period_type,
          metrics: payload.metrics ?? {},
          objections: payload.objections ?? [],
          highlights: normalizedHighlights,
          markdown_content: payload.markdown_content,
        })
        .eq('id', existingReport.id)
        .eq('client_id', client.id)
        .select('id,created_at')
        .single()

      if (updErr) throw updErr
      report = updatedReport
      mode = 'updated'
    }
  }

  if (!report) {
    const { data: insertedReport, error: repErr } = await supabase
      .from('audit_reports')
      .insert({
        client_id: client.id,
        period_type: payload.period_type,
        period_start: payload.period_start,
        period_end: payload.period_end,
        metrics: payload.metrics ?? {},
        objections: payload.objections ?? [],
        highlights: normalizedHighlights,
        markdown_content: payload.markdown_content,
      })
      .select('id,created_at')
      .single()

    if (repErr) throw repErr
    report = insertedReport
    mode = 'inserted'
  }

  // Upsert das recomendações isoladas por client_id (memória anti-repetição)
  let upsertedRecommendations = 0
  const nowIso = new Date().toISOString()
  for (const rec of payload.recommendations ?? []) {
    const slugKey = rec.slugKey.trim().toLowerCase()
    if (!slugKey) continue

    const { data: existing, error: exErr } = await supabase
      .from('audit_recommendations')
      .select('id,times_suggested')
      .eq('client_id', client.id)
      .eq('slug_key', slugKey)
      .maybeSingle()
    if (exErr) throw exErr

    const status = rec.status ?? 'pendente'
    if (existing) {
      const increment = status === 'pendente' || status === 'em_observacao' ? 1 : 0
      const { error } = await supabase
        .from('audit_recommendations')
        .update({
          last_report_id: report.id,
          category: rec.category,
          title: rec.title,
          recommendation: rec.recommendation,
          status,
          times_suggested: Number(existing.times_suggested ?? 1) + increment,
          evidence_notes: rec.evidenceNotes ?? null,
          last_checked_at: nowIso,
        })
        .eq('id', existing.id)
        .eq('client_id', client.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('audit_recommendations').insert({
        client_id: client.id,
        last_report_id: report.id,
        slug_key: slugKey,
        category: rec.category,
        title: rec.title,
        recommendation: rec.recommendation,
        status,
        times_suggested: 1,
        evidence_notes: rec.evidenceNotes ?? null,
        last_checked_at: nowIso,
      })
      if (error) throw error
    }
    upsertedRecommendations += 1
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        clientSlug,
        mode,
        reportId: report.id,
        createdAt: report.created_at,
        updatedConversations,
        upsertedRecommendations,
        warnings,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[publish-audit]', err instanceof Error ? err.message : err)
  process.exit(1)
})
