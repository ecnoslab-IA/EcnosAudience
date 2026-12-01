import 'dotenv/config'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const DEFAULT_MEDIA_BUCKET = 'ecnos-audience-media'

export function getMediaBucket(): string {
  return process.env.MEDIA_STORAGE_BUCKET?.trim() || DEFAULT_MEDIA_BUCKET
}

export function createAdminSupabase(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios.')
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}
