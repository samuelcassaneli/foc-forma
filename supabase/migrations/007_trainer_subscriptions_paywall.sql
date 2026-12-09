-- ============================================================================
-- FOC Forma — Migração 007:
--   1) Assinaturas do Personal (Mercado Pago R$ 39,90/mês + Trial 7 dias +
--      Dunning/Carência 7 dias + Metadados PCI-safe do cartão + Lembretes)
--   2) Histórico de Faturas B2B (trainer_invoices)
--   3) Bypass do Dono (samuel@focsmart.com.br e role admin)
--   4) CPF único validado (Módulo 11) + consentimento LGPD no cadastro do aluno
--   5) Coordenadas aproximadas (latitude/longitude/bairro) do personal para busca
--      por proximidade no diretório "Encontre seu personal"
--
-- SEGURANÇA / PCI / LGPD:
--   - NUNCA armazena número de cartão nem CVV (PCI via Mercado Pago).
--   - CPF fica em public.profile_sensitive (RLS: só o próprio usuário e o admin leem),
--     é UNIQUE (1 CPF = 1 conta), validado no banco e NUNCA retornado em RPCs públicas.
--   - Cadastro de aluno exige CPF válido + consentimento; o personal NÃO tem cadastro
--     gratuito (entra pela landing + paywall).
--   - Personal comum não pode auto-ativar assinatura para 'ativo' ou 'cortesia'.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CPF ÚNICO (Módulo 11) em tabela protegida + anti-duplicidade + LGPD
-- ----------------------------------------------------------------------------
create or replace function public.is_valid_cpf(p_cpf text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_digits text;
  v_sum int;
  v_i int;
  v_d1 int;
  v_d2 int;
begin
  if p_cpf is null then
    return false;
  end if;

  v_digits := regexp_replace(p_cpf, '\D', '', 'g');
  if length(v_digits) <> 11 then
    return false;
  end if;

  -- Rejeita sequências repetidas (00000000000, 11111111111, etc.)
  if v_digits ~ '^(\d)\1{10}$' then
    return false;
  end if;

  v_sum := 0;
  for v_i in 1..9 loop
    v_sum := v_sum + cast(substr(v_digits, v_i, 1) as int) * (11 - v_i);
  end loop;
  v_d1 := (v_sum * 10) % 11;
  if v_d1 = 10 then v_d1 := 0; end if;
  if v_d1 <> cast(substr(v_digits, 10, 1) as int) then
    return false;
  end if;

  v_sum := 0;
  for v_i in 1..10 loop
    v_sum := v_sum + cast(substr(v_digits, v_i, 1) as int) * (12 - v_i);
  end loop;
  v_d2 := (v_sum * 10) % 11;
  if v_d2 = 10 then v_d2 := 0; end if;

  return v_d2 = cast(substr(v_digits, 11, 1) as int);
end;
$$;

-- Coordenadas APROXIMADAS e bairro do personal (busca por proximidade; endereço exato nunca é guardado)
alter table public.profiles
  add column if not exists neighborhood text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

-- CPF e consentimento LGPD ficam em tabela SEPARADA, protegida por RLS
-- (somente o próprio usuário e o admin leem). Nunca entra em RPCs públicas nem em `profiles`,
-- que é legível por outras telas (ex.: vínculo personal/aluno).
create table if not exists public.profile_sensitive (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cpf text not null unique check (cpf ~ '^\d{11}$' and public.is_valid_cpf(cpf)),
  cpf_lgpd_consent boolean not null default false,
  cpf_lgpd_consent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profile_sensitive enable row level security;

create policy "profile_sensitive_select_own" on public.profile_sensitive
  for select using (user_id = auth.uid());

create policy "profile_sensitive_admin_select" on public.profile_sensitive
  for select using (public.is_admin());

-- Sem políticas de INSERT/UPDATE/DELETE para clientes: a gravação ocorre apenas pelo
-- trigger SECURITY DEFINER abaixo (1 CPF = 1 conta, garantido pelo UNIQUE do banco).
grant select on public.profile_sensitive to authenticated;

-- Trava ANTI-DUPLICIDADE no momento do cadastro (antes de criar o usuário no Auth):
-- todo cadastro com role 'aluno' exige CPF válido + consentimento LGPD e CPF ainda não usado.
create or replace function public.guard_student_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_cpf text := regexp_replace(coalesce(v_meta ->> 'cpf', ''), '\D', '', 'g');
begin
  if coalesce(v_meta ->> 'role', '') <> 'aluno' then
    return new;
  end if;

  if not public.is_valid_cpf(v_cpf) then
    raise exception 'CPF_INVALIDO: informe um CPF válido para criar a conta de aluno.'
      using errcode = '23514';
  end if;

  if coalesce(v_meta ->> 'cpf_consent', 'false') <> 'true' then
    raise exception 'CPF_CONSENTIMENTO: é necessário autorizar o uso do CPF para verificação de identidade.'
      using errcode = '23514';
  end if;

  if exists (select 1 from public.profile_sensitive where cpf = v_cpf) then
    raise exception 'CPF_DUPLICADO: este CPF já possui uma conta. Recupere sua conta pelo login.'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_student_signup on auth.users;
create trigger trg_guard_student_signup
  before insert on auth.users
  for each row
  execute function public.guard_student_signup();

-- Após criar o usuário: cria profile + registro sensível de CPF de forma atômica e
-- remove o CPF dos metadados do Auth (para que não fique espalhado).
create or replace function public.provision_student_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_cpf text := regexp_replace(coalesce(v_meta ->> 'cpf', ''), '\D', '', 'g');
begin
  if coalesce(v_meta ->> 'role', '') <> 'aluno' then
    return new;
  end if;

  insert into public.profiles (id, role, full_name, email)
  values (
    new.id,
    'aluno',
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email)
  )
  on conflict (id) do nothing;

  insert into public.profile_sensitive (user_id, cpf, cpf_lgpd_consent, cpf_lgpd_consent_at)
  values (new.id, v_cpf, true, now());

  update auth.users
  set raw_user_meta_data = raw_user_meta_data - 'cpf'
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists trg_provision_student_profile on auth.users;
create trigger trg_provision_student_profile
  after insert on auth.users
  for each row
  execute function public.provision_student_profile();

-- RPC booleana segura para checar disponibilidade de CPF no cadastro (sem expor dados de terceiros)
create or replace function public.check_cpf_available(p_cpf text)
returns table (
  valid boolean,
  available boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_valid boolean := public.is_valid_cpf(v_clean);
  v_exists boolean := false;
begin
  if not v_valid then
    return query select false, false;
    return;
  end if;

  select exists(
    select 1 from public.profile_sensitive where cpf = v_clean
  ) into v_exists;

  return query select true, (not v_exists);
end;
$$;

-- Sem acesso para clientes: liberar a RPC a anon/authenticated permitiria descobrir se um CPF
-- tem conta (enumeração de dado sensível). A unicidade é garantida no cadastro pelo
-- guard_student_signup + UNIQUE de profile_sensitive.
revoke execute on function public.check_cpf_available(text) from public, anon, authenticated;

-- Todo perfil de ALUNO criado/alterado pelo cliente precisa ter CPF registrado em
-- profile_sensitive. Fecha o atalho de cadastrar sem role nos metadados do Auth e depois
-- inserir/alterar o próprio profile como 'aluno' sem CPF. O provisionamento via trigger do
-- Auth (auth.uid() nulo) e o admin continuam passando; perfis antigos não são tocados.
create or replace function public.guard_student_profile_requires_cpf()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role <> 'aluno' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.role = 'aluno' then
    return new;
  end if;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if not exists (select 1 from public.profile_sensitive ps where ps.user_id = new.id) then
    raise exception 'CPF_OBRIGATORIO: conta de aluno exige CPF validado no cadastro.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_student_profile_requires_cpf on public.profiles;
create trigger trg_guard_student_profile_requires_cpf
  before insert or update of role on public.profiles
  for each row
  execute function public.guard_student_profile_requires_cpf();

-- ----------------------------------------------------------------------------
-- 2. ASSINATURAS DO PERSONAL (Mercado Pago R$ 39,90 + Trial 7d + Dunning 7d + PCI-safe)
-- ----------------------------------------------------------------------------
create table if not exists public.trainer_subscriptions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null unique references public.profiles (id) on delete cascade,
  plan_code text not null default 'personal_ilimitado',
  status text not null default 'pendente'
    check (status in ('pendente', 'trial', 'ativo', 'em_carencia', 'inadimplente', 'cancelado', 'cortesia')),
  monthly_amount_cents int not null default 3990 check (monthly_amount_cents >= 0),
  currency text not null default 'brl',
  trial_starts_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_billing_date timestamptz,
  grace_period_ends_at timestamptz,
  last_payment_failed_at timestamptz,
  last_payment_failure_reason text,
  retry_attempts int not null default 0,
  cancel_at_period_end boolean not null default false,
  provider text not null default 'mercadopago',
  provider_customer_id text,
  provider_subscription_id text,
  provider_checkout_session_id text,
  manage_payment_url text,
  -- Metadados PCI-safe (NUNCA número completo nem CVV!)
  card_brand text,
  card_last4 text check (card_last4 is null or card_last4 ~ '^\d{4}$'),
  card_exp_month int check (card_exp_month is null or card_exp_month between 1 and 12),
  card_exp_year int check (card_exp_year is null or card_exp_year between 2024 and 2100),
  card_expiry_notified_15d_at timestamptz,
  card_expiry_notified_7d_at timestamptz,
  renewal_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.trainer_subscriptions
  add column if not exists currency text not null default 'brl',
  add column if not exists trial_starts_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists next_billing_date timestamptz,
  add column if not exists grace_period_ends_at timestamptz,
  add column if not exists last_payment_failed_at timestamptz,
  add column if not exists last_payment_failure_reason text,
  add column if not exists retry_attempts int not null default 0,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists provider_customer_id text,
  add column if not exists provider_checkout_session_id text,
  add column if not exists manage_payment_url text,
  add column if not exists card_brand text,
  add column if not exists card_last4 text,
  add column if not exists card_exp_month int,
  add column if not exists card_exp_year int,
  add column if not exists card_expiry_notified_15d_at timestamptz,
  add column if not exists card_expiry_notified_7d_at timestamptz,
  add column if not exists renewal_notified_at timestamptz;

do $$
declare
  v_constraint text;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.trainer_subscriptions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.trainer_subscriptions drop constraint %I', v_constraint);
  end loop;
end $$;

alter table public.trainer_subscriptions
  add constraint trainer_subscriptions_status_check
  check (status in ('pendente', 'trial', 'ativo', 'em_carencia', 'inadimplente', 'cancelado', 'cortesia'));

create index if not exists idx_trainer_subscriptions_provider_sub
  on public.trainer_subscriptions (provider_subscription_id);

alter table public.trainer_subscriptions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'trainer_subscriptions'
      and policyname = 'trainer_subscriptions_trainer_select_own'
  ) then
    create policy "trainer_subscriptions_trainer_select_own" on public.trainer_subscriptions
      for select using (trainer_id = auth.uid());
  end if;
end $$;

grant select on public.trainer_subscriptions to authenticated;

-- ----------------------------------------------------------------------------
-- 3. HISTÓRICO DE FATURAS / COBRANÇAS DA ASSINATURA (Personal + Admin)
-- ----------------------------------------------------------------------------
create table if not exists public.trainer_invoices (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  subscription_id uuid references public.trainer_subscriptions (id) on delete set null,
  provider text not null default 'mercadopago',
  provider_payment_id text unique,
  amount_cents int not null check (amount_cents >= 0),
  currency text not null default 'brl',
  status text not null check (status in ('aprovado', 'pendente', 'falhou', 'estornado')),
  payment_method text,
  card_brand text,
  card_last4 text,
  failure_reason text,
  paid_at timestamptz,
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_trainer_invoices_trainer on public.trainer_invoices (trainer_id, created_at desc);
create index if not exists idx_trainer_invoices_status on public.trainer_invoices (status, created_at desc);

alter table public.trainer_invoices enable row level security;

create policy "trainer_invoices_trainer_select_own" on public.trainer_invoices
  for select using (trainer_id = auth.uid());

create policy "trainer_invoices_admin_select_all" on public.trainer_invoices
  for select using (public.is_admin());

grant select on public.trainer_invoices to authenticated;

-- ----------------------------------------------------------------------------
-- 4. BYPASS DO DONO + TRIAL 7 DIAS + CARÊNCIA 7 DIAS (DUNNING)
-- ----------------------------------------------------------------------------
create or replace function public.is_owner_exempt()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- O e-mail vem de auth.users (confirmado), NUNCA de public.profiles.email, que o próprio
  -- usuário consegue editar pela política profiles_update_own.
  select
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
    or exists (
      select 1 from auth.users u
      where u.id = auth.uid()
        and u.email_confirmed_at is not null
        and lower(u.email) in ('samuel@focsmart.com.br')
    );
$$;

grant execute on function public.is_owner_exempt() to authenticated;

-- Defesa extra: profiles.email sempre espelha o e-mail do Auth (o usuário não consegue
-- trocar o próprio e-mail de perfil para se passar por outra conta).
create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_email text;
begin
  select u.email into v_auth_email from auth.users u where u.id = new.id;
  if v_auth_email is not null then
    new.email := lower(v_auth_email);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_profile_email_from_auth on public.profiles;
create trigger trg_sync_profile_email_from_auth
  before insert or update of email on public.profiles
  for each row
  execute function public.sync_profile_email_from_auth();

create or replace function public.has_active_trainer_subscription()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_owner_exempt()
    or exists (
      select 1
      from public.trainer_subscriptions ts
      where ts.trainer_id = auth.uid()
        and (
          ts.status = 'cortesia'
          or (ts.status = 'ativo' and ts.current_period_end is not null and ts.current_period_end > now())
          or (ts.status = 'trial' and ts.trial_ends_at is not null and ts.trial_ends_at > now())
          or (ts.status = 'em_carencia' and ts.grace_period_ends_at is not null and ts.grace_period_ends_at > now())
        )
    );
$$;

grant execute on function public.has_active_trainer_subscription() to authenticated;

-- Consulta completa de status de assinatura + PCI-safe card + dunning + trial
drop function if exists public.get_my_subscription_status();

create or replace function public.get_my_subscription_status()
returns table (
  is_exempt boolean,
  has_access boolean,
  status text,
  plan_code text,
  monthly_amount_cents int,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  next_billing_date timestamptz,
  grace_period_ends_at timestamptz,
  last_payment_failure_reason text,
  retry_attempts int,
  provider text,
  manage_payment_url text,
  card_brand text,
  card_last4 text,
  card_exp_month int,
  card_exp_year int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_exempt boolean := public.is_owner_exempt();
  v_sub record;
  v_has_access boolean := false;
begin
  if v_exempt then
    return query
    select
      true,
      true,
      'cortesia'::text,
      'owner_exempt'::text,
      0::int,
      null::timestamptz,
      null::timestamptz,
      null::timestamptz,
      null::timestamptz,
      null::text,
      0::int,
      'manual'::text,
      null::text,
      null::text,
      null::text,
      null::int,
      null::int;
    return;
  end if;

  select ts.* into v_sub
  from public.trainer_subscriptions ts
  where ts.trainer_id = auth.uid()
  limit 1;

  if not found then
    return query
    select
      false,
      false,
      'sem_assinatura'::text,
      'personal_ilimitado'::text,
      3990::int,
      null::timestamptz,
      null::timestamptz,
      null::timestamptz,
      null::timestamptz,
      null::text,
      0::int,
      'mercadopago'::text,
      null::text,
      null::text,
      null::text,
      null::int,
      null::int;
    return;
  end if;

  v_has_access := (
    v_sub.status = 'cortesia'
    or (v_sub.status = 'ativo' and v_sub.current_period_end is not null and v_sub.current_period_end > now())
    or (v_sub.status = 'trial' and v_sub.trial_ends_at is not null and v_sub.trial_ends_at > now())
    or (v_sub.status = 'em_carencia' and v_sub.grace_period_ends_at is not null and v_sub.grace_period_ends_at > now())
  );

  return query
  select
    false,
    v_has_access,
    case
      when v_sub.status = 'trial' and (v_sub.trial_ends_at is null or v_sub.trial_ends_at <= now()) then 'pendente'::text
      when v_sub.status = 'em_carencia' and (v_sub.grace_period_ends_at is null or v_sub.grace_period_ends_at <= now()) then 'inadimplente'::text
      else v_sub.status
    end,
    v_sub.plan_code,
    v_sub.monthly_amount_cents,
    v_sub.trial_ends_at,
    v_sub.current_period_end,
    v_sub.next_billing_date,
    v_sub.grace_period_ends_at,
    v_sub.last_payment_failure_reason,
    coalesce(v_sub.retry_attempts, 0),
    v_sub.provider,
    v_sub.manage_payment_url,
    v_sub.card_brand,
    v_sub.card_last4,
    v_sub.card_exp_month,
    v_sub.card_exp_year;
end;
$$;

grant execute on function public.get_my_subscription_status() to authenticated;

-- Re-sincroniza profiles.email com o e-mail do Auth (desfaz qualquer e-mail editado à mão)
update public.profiles p
set email = lower(u.email)
from auth.users u
where u.id = p.id
  and u.email is not null
  and p.email is distinct from lower(u.email);

-- Garante registro de cortesia para a conta do dono, selecionada pelo e-mail CONFIRMADO do Auth
-- (nunca pelo profiles.email, que é editável pelo próprio usuário)
insert into public.trainer_subscriptions (
  trainer_id,
  plan_code,
  status,
  monthly_amount_cents,
  provider
)
select
  u.id,
  'owner_exempt',
  'cortesia',
  0,
  'manual'
from auth.users u
join public.profiles p on p.id = u.id
where lower(u.email) in ('samuel@focsmart.com.br')
  and u.email_confirmed_at is not null
on conflict (trainer_id) do update
set status = 'cortesia',
    plan_code = 'owner_exempt',
    monthly_amount_cents = 0,
    updated_at = now();

-- ----------------------------------------------------------------------------
-- 5. ATUALIZAÇÃO DAS RPCs PÚBLICAS DE DIRETÓRIO/PERFIL COM COORDENADAS APROXIMADAS
--    (Nunca expõe CPF, e-mail, endereço exato ou dados de cartão!)
-- ----------------------------------------------------------------------------
drop function if exists public.get_public_trainer_profile(text);
drop function if exists public.list_public_trainers();

create or replace function public.get_public_trainer_profile(p_slug text)
returns table (
  id uuid,
  full_name text,
  cref text,
  bio text,
  specialties text[],
  city text,
  neighborhood text,
  latitude double precision,
  longitude double precision,
  instagram text,
  phone text,
  public_slug text,
  service_mode text,
  monthly_price_cents int,
  discoverable_in_directory boolean,
  avatar_url text,
  plans_summary text,
  service_location text,
  rating_avg numeric,
  rating_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.full_name,
    p.cref,
    p.bio,
    coalesce(p.specialties, '{}'::text[]),
    p.city,
    p.neighborhood,
    p.latitude,
    p.longitude,
    p.instagram,
    p.phone,
    p.public_slug,
    coalesce(p.service_mode, 'hibrido'),
    p.monthly_price_cents,
    coalesce(p.discoverable_in_directory, false),
    p.avatar_url,
    p.plans_summary,
    p.service_location,
    round(coalesce(avg(r.rating), 0)::numeric, 1) as rating_avg,
    count(r.id) as rating_count
  from public.profiles p
  left join public.trainer_reviews r on r.trainer_id = p.id
  where lower(p.public_slug) = lower(p_slug)
    and p.role = 'personal'
    and p.public_profile_enabled = true
  group by p.id
  limit 1;
$$;

grant execute on function public.get_public_trainer_profile(text) to anon, authenticated;

create or replace function public.list_public_trainers()
returns table (
  id uuid,
  full_name text,
  cref text,
  bio text,
  specialties text[],
  city text,
  neighborhood text,
  latitude double precision,
  longitude double precision,
  instagram text,
  phone text,
  public_slug text,
  service_mode text,
  monthly_price_cents int,
  discoverable_in_directory boolean,
  avatar_url text,
  plans_summary text,
  service_location text,
  rating_avg numeric,
  rating_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.full_name,
    p.cref,
    p.bio,
    coalesce(p.specialties, '{}'::text[]),
    p.city,
    p.neighborhood,
    p.latitude,
    p.longitude,
    p.instagram,
    p.phone,
    p.public_slug,
    coalesce(p.service_mode, 'hibrido'),
    p.monthly_price_cents,
    coalesce(p.discoverable_in_directory, false),
    p.avatar_url,
    p.plans_summary,
    p.service_location,
    round(coalesce(avg(r.rating), 0)::numeric, 1) as rating_avg,
    count(r.id) as rating_count
  from public.profiles p
  left join public.trainer_reviews r on r.trainer_id = p.id
  where p.role = 'personal'
    and p.public_profile_enabled = true
    and p.discoverable_in_directory = true
    and p.public_slug is not null
  group by p.id
  order by count(r.id) desc, avg(r.rating) desc nulls last, p.full_name asc;
$$;

grant execute on function public.list_public_trainers() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. HARD PAYWALL TAMBÉM NO BACKEND (defesa em profundidade)
--    Políticas RESTRICTIVE de INSERT: um personal sem assinatura/trial/carência vigente
--    (e que não seja o dono) NÃO consegue criar novos alunos, fichas, avaliações nem cobranças,
--    mesmo chamando a API diretamente. O dono (is_owner_exempt) passa sempre.
-- ----------------------------------------------------------------------------
do $$
declare
  v_table text;
  v_policy text;
begin
  foreach v_table in array array['students', 'workout_plans', 'assessments', 'student_payments']
  loop
    if to_regclass(format('public.%I', v_table)) is not null then
      v_policy := format('%s_require_active_subscription', v_table);
      if not exists (
        select 1 from pg_policies
        where schemaname = 'public'
          and tablename = v_table
          and policyname = v_policy
      ) then
        execute format(
          'create policy %I on public.%I as restrictive for insert to authenticated with check (public.has_active_trainer_subscription())',
          v_policy,
          v_table
        );
      end if;
    end if;
  end loop;
end $$;
