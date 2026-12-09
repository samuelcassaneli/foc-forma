-- ============================================================================
-- FOC Forma — 010: Notificações Web Push (funcionam com o app fechado)
-- Idempotente. Aplicar manualmente no SQL Editor.
--
-- Decisões de design:
--  * push_subscriptions: cada linha é um dispositivo/navegador (endpoint único).
--    RLS estrita: o usuário só enxerga/cria/edita/remove as PRÓPRIAS linhas.
--    NÃO existe política de leitura para admin: endpoint + chaves p256dh/auth
--    são credenciais de envio e nem o dono precisa vê-las. O envio usa a
--    service_role dentro da Edge Function.
--  * notification_preferences: 1 linha por usuário; ausência de linha = tudo ligado.
--  * push_notification_log: controle anti-duplicidade (unique user_id + dedupe_key).
--    SEM políticas de cliente (RLS ligada, nenhuma policy) => só service_role acessa.
-- ============================================================================

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_type text not null default 'outro'
    check (device_type in ('android', 'ios', 'desktop', 'outro')),
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  failure_count int not null default 0
);

create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ----------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_enabled boolean not null default true,
  treino_finalizado boolean not null default true,
  lembrete_treino boolean not null default true,
  pagamento boolean not null default true,
  convite boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "notification_preferences_select_own" on public.notification_preferences;
create policy "notification_preferences_select_own" on public.notification_preferences
  for select using (user_id = auth.uid());

drop policy if exists "notification_preferences_insert_own" on public.notification_preferences;
create policy "notification_preferences_insert_own" on public.notification_preferences
  for insert with check (user_id = auth.uid());

drop policy if exists "notification_preferences_update_own" on public.notification_preferences;
create policy "notification_preferences_update_own" on public.notification_preferences
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notification_preferences_delete_own" on public.notification_preferences;
create policy "notification_preferences_delete_own" on public.notification_preferences
  for delete using (user_id = auth.uid());

grant select, insert, update, delete on public.notification_preferences to authenticated;

-- ----------------------------------------------------------------------------
create table if not exists public.push_notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  dedupe_key text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

-- RLS ligada e nenhuma policy: acesso exclusivo da service_role (Edge Functions).
alter table public.push_notification_log enable row level security;
revoke all on public.push_notification_log from anon, authenticated;
