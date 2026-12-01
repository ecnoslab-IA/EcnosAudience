-- EcnosAudience — Fase 2: Multi-Tenant Auth (RLS), Segurança de Colunas e Conformidade LGPD
-- Lei nº 13.709/2018 (LGPD): Minimização, Retenção, Trilha de Auditoria e Direito à Eliminação (Art. 18, VI).

-- 1. Vínculo de usuários autenticados (Supabase Auth) a clientes/perfis
create table if not exists public.client_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  role text not null check (role in ('admin', 'client')),
  full_name text,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists idx_client_users_user
  on public.client_users (user_id);

create index if not exists idx_client_users_client
  on public.client_users (client_id)
  where client_id is not null;

-- 2. Campos de governança LGPD na tabela clients
alter table public.clients
  add column if not exists lgpd_retention_days integer not null default 90
    check (lgpd_retention_days between 30 and 365),
  add column if not exists lgpd_dpo_contact text,
  add column if not exists lgpd_dpa_accepted_at timestamptz,
  add column if not exists lgpd_dpa_accepted_by uuid references auth.users(id) on delete set null;

-- 3. Trilha de Auditoria LGPD (append-only, isolada por client_id)
create table if not exists public.lgpd_audit_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null
    check (action in (
      'dpa_accepted',
      'retention_updated',
      'briefing_updated',
      'blacklist_added',
      'blacklist_removed',
      'contact_erased_lgpd',
      'retention_purged',
      'pdf_exported',
      'qr_instance_created',
      'qr_requested'
    )),
  target_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_lgpd_audit_logs_client_created
  on public.lgpd_audit_logs (client_id, created_at desc);

alter table public.client_users enable row level security;
alter table public.lgpd_audit_logs enable row level security;

-- 4. Funções auxiliares de autorização RLS (SECURITY DEFINER com search_path travado)
create or replace function public.is_ecnos_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.client_users cu
    where cu.user_id = auth.uid()
      and cu.role = 'admin'
  );
$$;

create or replace function public.user_has_client_access(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_ecnos_admin()
    or exists (
      select 1
      from public.client_users cu
      where cu.user_id = auth.uid()
        and cu.client_id = target_client_id
    );
$$;

-- 5. Proteção de colunas sensíveis em whatsapp_instances
-- Usuários autenticados (desktop) NUNCA podem ler webhook_secret ou evolution_api_key.
revoke select on public.whatsapp_instances from anon, authenticated;
grant select (id, client_id, instance_name, connection_status, last_seen_at, created_at)
  on public.whatsapp_instances to authenticated;

-- 6. Políticas RLS estritamente isoladas por client_id

-- client_users: usuário vê apenas seus próprios vínculos; admin vê todos
drop policy if exists "client_users_select_own" on public.client_users;
create policy "client_users_select_own" on public.client_users
  for select to authenticated
  using (user_id = auth.uid() or public.is_ecnos_admin());

-- clients: leitura e atualização de briefing/LGPD apenas para o próprio client_id (ou admin)
drop policy if exists "clients_select_scoped" on public.clients;
create policy "clients_select_scoped" on public.clients
  for select to authenticated
  using (public.user_has_client_access(id));

drop policy if exists "clients_update_scoped" on public.clients;
create policy "clients_update_scoped" on public.clients
  for update to authenticated
  using (public.user_has_client_access(id))
  with check (public.user_has_client_access(id));

-- whatsapp_instances: leitura somente do próprio client_id (sem segredos pelas grants acima)
drop policy if exists "whatsapp_instances_select_scoped" on public.whatsapp_instances;
create policy "whatsapp_instances_select_scoped" on public.whatsapp_instances
  for select to authenticated
  using (public.user_has_client_access(client_id));

-- client_blacklist: leitura, inclusão e remoção somente do próprio client_id
drop policy if exists "client_blacklist_select_scoped" on public.client_blacklist;
create policy "client_blacklist_select_scoped" on public.client_blacklist
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "client_blacklist_insert_scoped" on public.client_blacklist;
create policy "client_blacklist_insert_scoped" on public.client_blacklist
  for insert to authenticated
  with check (public.user_has_client_access(client_id));

drop policy if exists "client_blacklist_delete_scoped" on public.client_blacklist;
create policy "client_blacklist_delete_scoped" on public.client_blacklist
  for delete to authenticated
  using (public.user_has_client_access(client_id));

-- conversations: leitura e atualização controlada (ex.: marcar nao_contatar) do próprio client_id
drop policy if exists "conversations_select_scoped" on public.conversations;
create policy "conversations_select_scoped" on public.conversations
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "conversations_update_scoped" on public.conversations;
create policy "conversations_update_scoped" on public.conversations
  for update to authenticated
  using (public.user_has_client_access(client_id))
  with check (public.user_has_client_access(client_id));

-- messages: somente leitura do próprio client_id
drop policy if exists "messages_select_scoped" on public.messages;
create policy "messages_select_scoped" on public.messages
  for select to authenticated
  using (public.user_has_client_access(client_id));

-- followup_batches: leitura e atualização de entrega (status/delivered_at) do próprio client_id
drop policy if exists "followup_batches_select_scoped" on public.followup_batches;
create policy "followup_batches_select_scoped" on public.followup_batches
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "followup_batches_update_scoped" on public.followup_batches;
create policy "followup_batches_update_scoped" on public.followup_batches
  for update to authenticated
  using (public.user_has_client_access(client_id))
  with check (public.user_has_client_access(client_id));

-- followup_items: leitura e atualização (ex.: registrar recovered_value_cents) do próprio client_id
drop policy if exists "followup_items_select_scoped" on public.followup_items;
create policy "followup_items_select_scoped" on public.followup_items
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "followup_items_update_scoped" on public.followup_items;
create policy "followup_items_update_scoped" on public.followup_items
  for update to authenticated
  using (public.user_has_client_access(client_id))
  with check (public.user_has_client_access(client_id));

-- audit_reports e audit_recommendations: leitura do próprio client_id
drop policy if exists "audit_reports_select_scoped" on public.audit_reports;
create policy "audit_reports_select_scoped" on public.audit_reports
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "audit_recommendations_select_scoped" on public.audit_recommendations;
create policy "audit_recommendations_select_scoped" on public.audit_recommendations
  for select to authenticated
  using (public.user_has_client_access(client_id));

-- lgpd_audit_logs: append-only (select + insert apenas para o próprio client_id; nunca update/delete)
drop policy if exists "lgpd_audit_logs_select_scoped" on public.lgpd_audit_logs;
create policy "lgpd_audit_logs_select_scoped" on public.lgpd_audit_logs
  for select to authenticated
  using (public.user_has_client_access(client_id));

drop policy if exists "lgpd_audit_logs_insert_scoped" on public.lgpd_audit_logs;
create policy "lgpd_audit_logs_insert_scoped" on public.lgpd_audit_logs
  for insert to authenticated
  with check (public.user_has_client_access(client_id) and (actor_user_id is null or actor_user_id = auth.uid()));

-- 7. RPC LGPD Art. 18, VI — Direito à Eliminação (Esquecimento) de um titular por telefone
create or replace function public.lgpd_erase_contact(
  p_client_id uuid,
  p_phone_e164 text,
  p_add_to_blacklist boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_digits text;
  v_normalized text;
  v_alt text;
  v_deleted_conversations integer := 0;
  v_phone_hash text;
begin
  if not public.user_has_client_access(p_client_id) then
    raise exception 'Acesso negado ao cliente informado.';
  end if;

  v_digits := regexp_replace(coalesce(p_phone_e164, ''), '\D', '', 'g');
  if length(v_digits) < 10 or length(v_digits) > 15 then
    raise exception 'Telefone inválido para eliminação LGPD.';
  end if;

  if (length(v_digits) = 10 or length(v_digits) = 11) and left(v_digits, 2) <> '55' then
    v_digits := '55' || v_digits;
  end if;

  v_normalized := '+' || v_digits;

  -- Variante com/sem 9º dígito brasileiro
  if left(v_digits, 2) = '55' and length(v_digits) = 13 and substr(v_digits, 5, 1) = '9' then
    v_alt := '+' || substr(v_digits, 1, 4) || substr(v_digits, 6);
  elsif left(v_digits, 2) = '55' and length(v_digits) = 12 then
    v_alt := '+' || substr(v_digits, 1, 4) || '9' || substr(v_digits, 5);
  else
    v_alt := v_normalized;
  end if;

  -- Exclui conversas (messages e followup_items caem em cascata por FK ON DELETE CASCADE)
  delete from public.conversations
  where client_id = p_client_id
    and (
      phone_e164 in (v_normalized, v_alt)
      or remote_jid in (substr(v_normalized, 2) || '@s.whatsapp.net', substr(v_alt, 2) || '@s.whatsapp.net')
    );

  get diagnostics v_deleted_conversations = row_count;

  if p_add_to_blacklist then
    insert into public.client_blacklist (client_id, phone_e164, label)
    values (p_client_id, v_normalized, 'LGPD — Titular solicitou eliminação/bloqueio')
    on conflict (client_id, phone_e164) do nothing;
  end if;

  -- Grava apenas hash SHA-256 no log LGPD (nunca persiste o telefone eliminado no log)
  v_phone_hash := encode(digest(v_normalized, 'sha256'), 'hex');

  insert into public.lgpd_audit_logs (client_id, actor_user_id, action, target_hash, metadata)
  values (
    p_client_id,
    auth.uid(),
    'contact_erased_lgpd',
    v_phone_hash,
    jsonb_build_object(
      'deleted_conversations', v_deleted_conversations,
      'added_to_blacklist', p_add_to_blacklist
    )
  );

  return jsonb_build_object(
    'ok', true,
    'deleted_conversations', v_deleted_conversations,
    'added_to_blacklist', p_add_to_blacklist,
    'target_hash', v_phone_hash
  );
end;
$$;

grant execute on function public.lgpd_erase_contact(uuid, text, boolean) to authenticated;

-- 8. RPC LGPD Art. 15 e 16 — Expurgo de mensagens acima do prazo de retenção configurado pelo cliente
create or replace function public.lgpd_purge_expired_data(p_client_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_retention_days integer;
  v_cutoff timestamptz;
  v_deleted_messages integer := 0;
begin
  if not public.user_has_client_access(p_client_id) then
    raise exception 'Acesso negado ao cliente informado.';
  end if;

  select lgpd_retention_days into v_retention_days
  from public.clients
  where id = p_client_id;

  v_retention_days := coalesce(v_retention_days, 90);
  v_cutoff := now() - make_interval(days => v_retention_days);

  delete from public.messages
  where client_id = p_client_id
    and occurred_at < v_cutoff;

  get diagnostics v_deleted_messages = row_count;

  insert into public.lgpd_audit_logs (client_id, actor_user_id, action, metadata)
  values (
    p_client_id,
    auth.uid(),
    'retention_purged',
    jsonb_build_object(
      'retention_days', v_retention_days,
      'cutoff', v_cutoff,
      'deleted_messages', v_deleted_messages
    )
  );

  return jsonb_build_object(
    'ok', true,
    'retention_days', v_retention_days,
    'deleted_messages', v_deleted_messages
  );
end;
$$;

grant execute on function public.lgpd_purge_expired_data(uuid) to authenticated;
