-- ============================================================================
-- FOC Forma — Migração 006: Painel do Dono/Admin (/admin), Segurança RBAC/RLS,
-- Tabela de Assinaturas B2B (preparação futura) e Logs de Atividade p/ Suporte.
--
-- SEGURANÇA:
--   - NENHUMA conta admin padrão ou senha fixa é criada por esta migração.
--   - Nenhum usuário autenticado pode se autopromover a role = 'admin' (trigger).
--   - Para promover a conta oficial do dono (Samuel) depois de criá-la no Auth,
--     execute manualmente no SQL Editor do Supabase (service_role):
--       UPDATE public.profiles SET role = 'admin' WHERE email = 'SEU_EMAIL_AQUI';
-- ============================================================================

-- 1. Permitir role = 'admin' em public.profiles (além de 'personal' e 'aluno')
do $$
declare
  v_constraint text;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', v_constraint);
  end loop;
end $$;

alter table public.profiles
  add constraint profiles_role_check check (role in ('personal', 'aluno', 'admin'));

-- 2. Função auxiliar segura para checar se o usuário logado é admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- 3. Proteção contra escalação de privilégio: impede qualquer usuário não-admin
--    de se inserir ou atualizar para role = 'admin' via API/client.
--    (No SQL Editor / service_role, auth.uid() é NULL, permitindo ao dono promover sua conta.)
create or replace function public.prevent_self_admin_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'admin' then
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Acesso negado: apenas administradores podem atribuir papel admin.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin' then
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Acesso negado: apenas administradores podem alterar papel admin.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_self_admin_escalation on public.profiles;
create trigger trg_prevent_self_admin_escalation
  before insert or update of role on public.profiles
  for each row
  execute function public.prevent_self_admin_escalation();

-- 4. Políticas RLS somente-leitura para ADMIN visualizar dados globais no /admin
do $$
declare
  v_table text;
  v_policy text;
begin
  foreach v_table in array array[
    'profiles',
    'students',
    'student_payments',
    'workout_plans',
    'workout_checkins',
    'assessments',
    'training_requests'
  ]
  loop
    if to_regclass(format('public.%I', v_table)) is not null then
      v_policy := format('%s_admin_select_all', v_table);
      if not exists (
        select 1 from pg_policies
        where schemaname = 'public'
          and tablename = v_table
          and policyname = v_policy
      ) then
        execute format(
          'create policy %I on public.%I for select using (public.is_admin())',
          v_policy,
          v_table
        );
      end if;
    end if;
  end loop;
end $$;

-- 5. Estrutura preparada para receita de assinatura B2B do Personal (paywall futuro — fase posterior)
create table if not exists public.trainer_subscriptions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null unique references public.profiles (id) on delete cascade,
  plan_code text not null default 'personal_ilimitado',
  status text not null default 'trial'
    check (status in ('trial', 'ativo', 'inadimplente', 'cancelado', 'cortesia')),
  monthly_amount_cents int not null default 0 check (monthly_amount_cents >= 0),
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trainer_subscriptions_status on public.trainer_subscriptions (status);
alter table public.trainer_subscriptions enable row level security;

create policy "trainer_subscriptions_admin_all" on public.trainer_subscriptions
  for all using (public.is_admin())
  with check (public.is_admin());

create policy "trainer_subscriptions_trainer_select_own" on public.trainer_subscriptions
  for select using (trainer_id = auth.uid());

grant select, insert, update, delete on public.trainer_subscriptions to authenticated;

-- 6. Tabela de Logs de Atividade para Suporte (RLS estritamente somente-admin para leitura)
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  user_email text,
  user_name text,
  user_role text,
  event_type text not null check (
    event_type in ('cadastro', 'login', 'convite', 'pagamento', 'erro', 'onboarding', 'solicitacao', 'sistema')
  ),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created on public.activity_logs (created_at desc);
create index if not exists idx_activity_logs_type on public.activity_logs (event_type, created_at desc);
create index if not exists idx_activity_logs_user on public.activity_logs (user_id, created_at desc);

alter table public.activity_logs enable row level security;

-- Somente ADMIN pode ler os logs de atividade (personal, aluno e anon nunca têm acesso)
create policy "activity_logs_admin_select_only" on public.activity_logs
  for select using (public.is_admin());

grant select on public.activity_logs to authenticated;

-- RPC segura para registrar eventos de atividade/suporte com identidade verificada via auth.uid()
create or replace function public.log_activity_event(
  p_event_type text,
  p_action text,
  p_details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_role text;
  v_id uuid;
begin
  if p_event_type not in (
    'cadastro', 'login', 'convite', 'pagamento', 'erro', 'onboarding', 'solicitacao', 'sistema'
  ) then
    raise exception 'Tipo de evento inválido: %', p_event_type;
  end if;

  if v_uid is not null then
    select p.email, p.full_name, p.role
      into v_email, v_name, v_role
    from public.profiles p
    where p.id = v_uid;

    if v_email is null then
      select u.email into v_email from auth.users u where u.id = v_uid;
    end if;
  end if;

  insert into public.activity_logs (
    user_id,
    user_email,
    user_name,
    user_role,
    event_type,
    action,
    details
  )
  values (
    v_uid,
    v_email,
    coalesce(v_name, 'Sistema'),
    coalesce(v_role, 'anon'),
    p_event_type,
    left(trim(p_action), 180),
    coalesce(p_details, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.log_activity_event(text, text, jsonb) to authenticated;
