-- EcnosAudience — Fase 1.2: Origem do Lead (Meta Ads vs Orgânico) + Memória Anti-Repetição por Cliente

-- 1. Origem do lead na conversa (detectada automaticamente via externalAdReply/CTWA do Meta Ads)
alter table public.conversations
  add column if not exists lead_source text not null default 'organico'
    check (lead_source in ('meta_ads', 'organico', 'indicacao', 'outro')),
  add column if not exists ad_context jsonb;

create index if not exists idx_conversations_client_source
  on public.conversations (client_id, lead_source, last_message_at desc);

-- 2. Recomendações de Auditoria isoladas por client_id (evita auditorias repetitivas e acompanha execução)
create table if not exists public.audit_recommendations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  last_report_id uuid references public.audit_reports(id) on delete set null,
  slug_key text not null,
  category text not null
    check (category in ('script', 'gargalo', 'abordagem', 'tempo_resposta', 'qualificacao', 'fechamento', 'outro')),
  title text not null,
  recommendation text not null,
  status text not null default 'pendente'
    check (status in ('pendente', 'em_observacao', 'aplicada', 'ignorada', 'resolvida')),
  times_suggested integer not null default 1 check (times_suggested >= 1),
  evidence_notes text,
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, slug_key)
);

create index if not exists idx_audit_recommendations_client_status
  on public.audit_recommendations (client_id, status, updated_at desc);

drop trigger if exists trg_audit_recommendations_updated_at on public.audit_recommendations;
create trigger trg_audit_recommendations_updated_at
  before update on public.audit_recommendations
  for each row execute function public.set_updated_at();

alter table public.audit_recommendations enable row level security;
