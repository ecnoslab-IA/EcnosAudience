/**
 * Serviço de transcrição automática de áudio (entrada e saída).
 * Portado do AIRBNB (Gemini Flash com fallback + OpenAI gpt-4o-mini-transcribe),
 * isolado por client_id e salvando uma única vez sem reprocessar.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  downloadMediaFromEvolution,
  resolveEvolutionConfig,
  type DownloadedMedia,
} from '../evolution/client.js'
import { getMediaBucket } from '../lib/supabase.js'

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024 // 25 MB
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const GEMINI_DEFAULT_MODEL = 'gemini-3-flash-preview'
const GEMINI_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
] as const

const AUDIO_EXTENSIONS: Record<string, string> = {
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'audio/aac': 'aac',
}

export function audioExtensionFromMime(mime: string): string {
  const base = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  return AUDIO_EXTENSIONS[base] ?? 'ogg'
}

export function isGeminiKey(key?: string | null): boolean {
  const trimmed = key?.trim() ?? ''
  if (!trimmed) return false
  if (trimmed.startsWith('AIza') || trimmed.startsWith('AQ.')) return true
  const envGemini = process.env.GEMINI_API_KEY?.trim()
  return Boolean(envGemini && trimmed === envGemini)
}

export function resolveTranscriptionApiKey(explicitKey?: string): string | undefined {
  if (explicitKey !== undefined) {
    return explicitKey.trim() || undefined
  }
  return process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || undefined
}

type GeminiResponseBody = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] }
  }[]
}

async function transcribeWithGemini(params: {
  audioBytes: Uint8Array
  mime: string
  key: string
  model?: string
  fetcher: typeof fetch
}): Promise<string> {
  const primary = params.model?.trim() || process.env.GEMINI_TRANSCRICAO_MODEL?.trim() || GEMINI_DEFAULT_MODEL
  const candidates = Array.from(new Set([primary, ...GEMINI_FALLBACK_MODELS])).slice(0, 3)
  const mimeType = params.mime.split(';')[0]?.trim() || 'audio/ogg'
  const base64 = Buffer.from(params.audioBytes).toString('base64')

  let lastStatus = 0
  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i]
    const response = await params.fetcher(`${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.key,
      },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Transcreva fielmente este áudio em português brasileiro. Retorne apenas o texto falado, sem comentários, sem aspas e sem marcações.',
              },
              { inlineData: { mimeType, data: base64 } },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 2048,
          thinkingConfig: { thinkingLevel: 'LOW' },
        },
      }),
    })

    if (!response.ok) {
      lastStatus = response.status
      if ((response.status === 503 || response.status === 429) && i + 1 < candidates.length) {
        continue
      }
      throw new Error(`Transcrição Gemini indisponível (${response.status})`)
    }

    const body = (await response.json()) as GeminiResponseBody
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .filter(p => !p.thought && typeof p.text === 'string')
      .map(p => p.text ?? '')
      .join('')
      .trim()

    if (!text || [...text].length > 4096) {
      throw new Error('Transcrição vazia ou acima de 4096 caracteres')
    }
    return text
  }

  throw new Error(`Transcrição Gemini indisponível (${lastStatus || 503})`)
}

async function transcribeWithOpenAI(params: {
  audioBytes: Uint8Array
  mime: string
  key: string
  model?: string
  fetcher: typeof fetch
}): Promise<string> {
  const model = params.model?.trim() || process.env.OPENAI_TRANSCRICAO_MODEL?.trim() || 'gpt-4o-mini-transcribe'
  const ext = audioExtensionFromMime(params.mime)
  const form = new FormData()
  const blob = new Blob([Buffer.from(params.audioBytes)], { type: params.mime })
  form.append('file', blob, `audio.${ext}`)
  form.append('model', model)
  form.append('language', 'pt')
  form.append('response_format', 'json')

  const response = await params.fetcher('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${params.key}` },
    body: form,
    signal: AbortSignal.timeout(25_000),
  })

  if (!response.ok) {
    throw new Error(`Transcrição OpenAI indisponível (${response.status})`)
  }

  const data = (await response.json()) as { text?: unknown }
  const text = typeof data.text === 'string' ? data.text.trim() : ''
  if (!text || [...text].length > 4096) {
    throw new Error('Transcrição vazia ou acima de 4096 caracteres')
  }
  return text
}

/** Transcreve bytes de áudio usando Gemini (se chave Gemini) ou OpenAI. */
export async function transcribeAudioBuffer(
  audioBytes: Uint8Array,
  mime: string,
  options: { key?: string; model?: string; fetcher?: typeof fetch } = {},
): Promise<string> {
  const key = resolveTranscriptionApiKey(options.key)
  if (!key) throw new Error('GEMINI_API_KEY ou OPENAI_API_KEY ausente para transcrição')
  if (!audioBytes.byteLength || audioBytes.byteLength > MAX_AUDIO_BYTES) {
    throw new Error('Tamanho de áudio inválido')
  }

  const fetcher = options.fetcher ?? fetch
  if (isGeminiKey(key)) {
    return transcribeWithGemini({ audioBytes, mime, key, model: options.model, fetcher })
  }
  return transcribeWithOpenAI({ audioBytes, mime, key, model: options.model, fetcher })
}

type PendingAudioRow = {
  id: string
  client_id: string
  conversation_id: string
  instance_id: string
  from_me: boolean
  text_content: string | null
  media_path: string | null
  media_mime: string | null
  media_origin: { key: unknown; message: unknown } | null
  transcription_status: string
  whatsapp_instances: {
    instance_name: string
    evolution_base_url: string | null
    evolution_api_key: string | null
  } | null
}

export type TranscriptionRunSummary = {
  processed: number
  succeeded: number
  failed: number
  skipped: number
  errors: { messageId: string; error: string }[]
}

/**
 * Processa áudios pendentes (entrada e saída) de forma idempotente:
 * baixa da Evolution -> salva no bucket privado -> transcreve -> persiste `text_content`.
 */
export async function transcribePendingAudios(
  db: SupabaseClient,
  options: {
    clientId?: string
    limit?: number
    downloadMedia?: (
      config: ReturnType<typeof resolveEvolutionConfig>,
      origin: { key: unknown; message: unknown },
    ) => Promise<DownloadedMedia>
    transcribe?: typeof transcribeAudioBuffer
  } = {},
): Promise<TranscriptionRunSummary> {
  const limit = Math.max(1, Math.min(options.limit ?? 25, 100))
  const downloadMedia = options.downloadMedia ?? downloadMediaFromEvolution
  const transcribe = options.transcribe ?? transcribeAudioBuffer
  const bucket = getMediaBucket()

  let query = db
    .from('messages')
    .select(
      'id,client_id,conversation_id,instance_id,from_me,text_content,media_path,media_mime,media_origin,transcription_status,whatsapp_instances(instance_name,evolution_base_url,evolution_api_key)',
    )
    .eq('msg_type', 'audio')
    .eq('transcription_status', 'pendente')
    .order('created_at', { ascending: true })
    .limit(limit)

  if (options.clientId) {
    query = query.eq('client_id', options.clientId)
  }

  const { data, error } = await query
  if (error) throw error

  const rows = (data ?? []) as unknown as PendingAudioRow[]
  const summary: TranscriptionRunSummary = {
    processed: rows.length,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  }

  for (const row of rows) {
    // Nunca reprocessar áudio que já tem texto salvo
    if (row.text_content?.trim()) {
      await db
        .from('messages')
        .update({ transcription_status: 'ok' })
        .eq('id', row.id)
        .eq('client_id', row.client_id)
      summary.skipped += 1
      continue
    }

    try {
      let audioBytes: Uint8Array
      let mediaPath = row.media_path
      let mediaMime = row.media_mime ?? 'audio/ogg'

      if (mediaPath) {
        const downloaded = await db.storage.from(bucket).download(mediaPath)
        if (downloaded.error || !downloaded.data) {
          throw new Error(`Falha ao ler áudio do Storage: ${downloaded.error?.message ?? 'vazio'}`)
        }
        audioBytes = new Uint8Array(await downloaded.data.arrayBuffer())
      } else {
        if (!row.media_origin || !row.whatsapp_instances) {
          throw new Error('media_origin ou instância ausente para download do áudio')
        }
        const evoConfig = resolveEvolutionConfig(row.whatsapp_instances)
        const media = await downloadMedia(evoConfig, row.media_origin)
        audioBytes = Buffer.from(media.base64, 'base64')
        mediaMime = media.mime || mediaMime

        if (!audioBytes.byteLength || audioBytes.byteLength > MAX_AUDIO_BYTES) {
          throw new Error('Áudio fora do limite permitido (0 < tamanho <= 25MB)')
        }

        const ext = audioExtensionFromMime(mediaMime)
        mediaPath = `${row.client_id}/${row.conversation_id}/${row.id}.${ext}`

        const upload = await db.storage.from(bucket).upload(mediaPath, audioBytes, {
          contentType: mediaMime,
          upsert: true,
        })
        if (upload.error) {
          throw new Error(`Falha ao salvar áudio no Storage: ${upload.error.message}`)
        }
      }

      const transcript = await transcribe(audioBytes, mediaMime)

      const updateRes = await db
        .from('messages')
        .update({
          text_content: transcript,
          media_path: mediaPath,
          media_mime: mediaMime,
          transcription_status: 'ok',
        })
        .eq('id', row.id)
        .eq('client_id', row.client_id)

      if (updateRes.error) throw updateRes.error
      summary.succeeded += 1
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      await db
        .from('messages')
        .update({ transcription_status: 'erro' })
        .eq('id', row.id)
        .eq('client_id', row.client_id)
      summary.failed += 1
      summary.errors.push({ messageId: row.id, error: message })
    }
  }

  return summary
}
