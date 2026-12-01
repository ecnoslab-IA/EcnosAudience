-- EcnosAudience — Fase 1 MVP Initial Schema
-- Multi-tenant, 100% passivo, isolamento estrito por client_id.

create extension if not exists pgcrypto;

-- 1. Clientes (tenants isolados)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'onboarding'
    check (status in ('onboarding', 'sprint', 'active', 'paused')),
  ticket_medio_cents integer not null default 0 check (ticket_medio_cents >= 0),
  whatsapp_group_entrega text,
  briefing jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Instâncias Evolution (somente leitura/escuta)
create table if not exists public.whatsapp_instances (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  instance_name text not null unique,
  evolution_base_url text,
  evolution_api_key text,
  webhook_secret text not null,
  connection_status text not null default 'unknown',
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_instances_client
  on public.whatsapp_instances (client_id);

-- 3. Blacklist por cliente (verificada no webhook ANTES de gravar texto ou baixar mídia)
create table if not exists public.client_blacklist (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  phone_e164 text not null,
  label text,
  created_at timestamptz not null default now(),
  unique (client_id, phone_e164)
);

create index if not exists idx_client_blacklist_client_phone
  on public.client_blacklist (client_id, phone_e164);

-- 4. Conversas (isoladas por client_id e instância)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  instance_id uuid not null references public.whatsapp_instances(id) on delete cascade,
  remote_jid text not null,
  lid_jid text,
  phone_e164 text,
  contact_name text,
  is_commercial_lead boolean,
  temperature text check (temperature in ('quente', 'morno', 'frio', 'descartado')),
  funnel_stage text,
  contact_status text not null default 'ativo'
    check (contact_status in ('ativo', 'pausa', 'nao_contatar', 'encerrado')),
  first_inbound_at timestamptz,
  first_response_at timestamptz,
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (instance_id, remote_jid)
);

create index if not exists idx_conversations_client_last_msg
  on public.conversations (client_id, last_message_at desc);

create index if not exists idx_conversations_instance_lid
  on public.conversations (instance_id, lid_jid)
  where lid_jid is not null;

create index if not exists idx_conversations_client_phone
  on public.conversations (client_id, phone_e164)
  where phone_e164 is not null;

-- 5. Mensagens (entrada e saída; áudio salvo uma vez para transcrição)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  instance_id uuid not null references public.whatsapp_instances(id) on delete cascade,
  external_id text not null,
  from_me boolean not null,
  msg_type text not null
    check (msg_type in ('texto', 'audio', 'imagem', 'video', 'documento', 'vcard', 'outro')),
  text_content text,
  media_path text,
  media_mime text,
  media_origin jsonb,
  transcription_status text not null default 'na'
    check (transcription_status in ('na', 'pendente', 'ok', 'erro')),
  quoted_external_id text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (instance_id, external_id)
);

create index if not exists idx_messages_conversation_occurred
  on public.messages (conversation_id, occurred_at asc);

create index if not exists idx_messages_client_occurred
  on public.messages (client_id, occurred_at desc);

create index if not exists idx_messages_pending_transcription
  on public.messages (client_id, created_at asc)
  where msg_type = 'audio' and transcription_status = 'pendente';

-- 6. Lotes da Fila de Follow-up (entrega manual pela equipe do cliente)
create table if not exists public.followup_batches (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  batch_date date not null,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'aprovado', 'entregue')),
  delivered_at timestamptz,
  summary_metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_followup_batches_client_status
  on public.followup_batches (client_id, status, delivered_at desc);

-- 7. Itens da Fila de Follow-up + Auditoria de Execução/Reengajamento
create table if not exists public.followup_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.followup_batches(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  temperature text not null check (temperature in ('quente', 'morno')),
  context_summary text not null,
  suggested_message text not null,
  wa_link text not null,
  executed boolean not null default false,
  executed_at timestamptz,
  reengaged boolean not null default false,
  reengaged_at timestamptz,
  recovered_value_cents integer check (recovered_value_cents is null or recovered_value_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_followup_items_batch
  on public.followup_items (batch_id);

create index if not exists idx_followup_items_client_audit
  on public.followup_items (client_id, executed, reengaged);

-- 8. Relatórios de Auditoria (diário, semanal, sprint)
create table if not exists public.audit_reports (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  period_type text not null check (period_type in ('diario', 'semanal', 'sprint')),
  period_start timestamptz not null,
  period_end timestamptz not null,
  metrics jsonb not null default '{}'::jsonb,
  objections jsonb not null default '[]'::jsonb,
  highlights jsonb not null default '{}'::jsonb,
  markdown_content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_reports_client_created
  on public.audit_reports (client_id, created_at desc);

-- Trigger genérico de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_followup_batches_updated_at on public.followup_batches;
create trigger trg_followup_batches_updated_at
  before update on public.followup_batches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_followup_items_updated_at on public.followup_items;
create trigger trg_followup_items_updated_at
  before update on public.followup_items
  for each row execute function public.set_updated_at();

-- RLS habilitado em todas as tabelas (bloqueado por padrão para anon/authenticated;
-- o backend MVP opera exclusivamente com service_role).
alter table public.clients enable row level security;
alter table public.whatsapp_instances enable row level security;
alter table public.client_blacklist enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.followup_batches enable row level security;
alter table public.followup_items enable row level security;
alter table public.audit_reports enable row level security;

-- Bucket privado para áudios (usado apenas na transcrição, sem URL pública)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ecnos-audience-media',
  'ecnos-audience-media',
  false,
  26214400,
  array[
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/webm',
    'audio/wav',
    'audio/aac',
    'audio/opus'
  ]
)
on conflict (id) do nothing;
