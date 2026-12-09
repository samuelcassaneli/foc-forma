-- ============================================================================
-- FOC Forma — Migração 009: identidade do PERSONAL (CPF obrigatório + formato do CREF)
-- ============================================================================
-- Contexto: o cadastro de personal (/assinar) aceitava qualquer dado (ex.: CREF falso, sem CPF).
--
--   - CPF obrigatório no cadastro do personal, com dígitos verificadores (public.is_valid_cpf,
--     da 007) e UNICIDADE (1 CPF = 1 conta, seja aluno ou personal) em public.profile_sensitive
--     (RLS da 007: só o próprio usuário e o admin leem; nunca exposto a outros usuários).
--   - CREF: validação de FORMATO apenas (número de 1 a 6 dígitos, G/P e UF opcionais).
--     NÃO comprova que o CREF existe nem que pertence ao usuário: os CREFs não têm API pública.
--   - Personais antigos sem CPF registram pelo onboarding via RPC register_my_cpf().
--
-- Não altera nada do fluxo de aluno (007) nem das ações de admin (008). Idempotente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Formato do CREF (mesma regra de src/domain/cref.ts)
-- ----------------------------------------------------------------------------
create or replace function public.normalize_cref(p_cref text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := regexp_replace(upper(coalesce(p_cref, '')), '\s+', '', 'g');
  m text[];
begin
  v := regexp_replace(v, '^CREF:?', '');
  m := regexp_match(v, '^(\d{1,6})(?:-?([GP]))?(?:/([A-Z]{2}))?$');
  if m is null or m[1] ~ '^0+$' then
    return null;
  end if;
  if m[3] is not null and m[3] <> all (array[
    'AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA',
    'PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'
  ]) then
    return null;
  end if;
  return m[1] || coalesce('-' || m[2], '') || coalesce('/' || m[3], '');
end;
$$;

-- Validação de FORMATO. Não prova que o registro é real (não há API pública dos CREFs).
create or replace function public.is_valid_cref_format(p_cref text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select public.normalize_cref(p_cref) is not null;
$$;

grant execute on function public.normalize_cref(text) to anon, authenticated;
grant execute on function public.is_valid_cref_format(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2) Cadastro do personal no Auth: CPF válido + consentimento + CPF não usado + CREF válido
-- ----------------------------------------------------------------------------
create or replace function public.guard_trainer_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_cpf text := regexp_replace(coalesce(v_meta ->> 'cpf', ''), '\D', '', 'g');
begin
  if coalesce(v_meta ->> 'role', '') <> 'personal' then
    return new;
  end if;

  if not public.is_valid_cpf(v_cpf) then
    raise exception 'CPF_INVALIDO: informe um CPF válido para criar a conta de personal.'
      using errcode = '23514';
  end if;

  if coalesce(v_meta ->> 'cpf_consent', 'false') <> 'true' then
    raise exception 'CPF_CONSENTIMENTO: é necessário autorizar o uso do CPF para verificação de identidade.'
      using errcode = '23514';
  end if;

  if not public.is_valid_cref_format(v_meta ->> 'cref') then
    raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.'
      using errcode = '23514';
  end if;

  if exists (select 1 from public.profile_sensitive where cpf = v_cpf) then
    raise exception 'CPF_DUPLICADO: este CPF já possui uma conta. Recupere sua conta pelo login.'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_trainer_signup on auth.users;
create trigger trg_guard_trainer_signup
  before insert on auth.users
  for each row
  execute function public.guard_trainer_signup();

-- Após criar o usuário: profile do personal + CPF em profile_sensitive, de forma atômica,
-- e remove o CPF dos metadados do Auth.
create or replace function public.provision_trainer_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_cpf text := regexp_replace(coalesce(v_meta ->> 'cpf', ''), '\D', '', 'g');
begin
  if coalesce(v_meta ->> 'role', '') <> 'personal' then
    return new;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, cref)
  values (
    new.id,
    'personal',
    coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    nullif(trim(v_meta ->> 'phone'), ''),
    public.normalize_cref(v_meta ->> 'cref')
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

drop trigger if exists trg_provision_trainer_profile on auth.users;
create trigger trg_provision_trainer_profile
  after insert on auth.users
  for each row
  execute function public.provision_trainer_profile();

-- ----------------------------------------------------------------------------
-- 3) Perfil de PERSONAL criado/alterado pelo cliente: CREF com formato válido e CPF registrado
-- ----------------------------------------------------------------------------
-- Provisionamento pelo Auth (auth.uid() nulo) e admin passam. O dono isento (is_owner_exempt)
-- não precisa de CPF. Perfis antigos só são checados quando o CREF ou o papel mudam.
create or replace function public.guard_trainer_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_changed boolean := tg_op = 'INSERT' or old.role is distinct from new.role;
begin
  if new.role <> 'personal' then
    return new;
  end if;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if v_role_changed or new.cref is distinct from old.cref then
    if not public.is_valid_cref_format(new.cref) then
      raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.'
        using errcode = '23514';
    end if;
    new.cref := public.normalize_cref(new.cref);
  end if;

  if v_role_changed
     and not public.is_owner_exempt()
     and not exists (select 1 from public.profile_sensitive ps where ps.user_id = new.id) then
    raise exception 'CPF_OBRIGATORIO: conta de personal exige CPF validado no cadastro.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_trainer_profile_identity on public.profiles;
create trigger trg_guard_trainer_profile_identity
  before insert or update of role, cref on public.profiles
  for each row
  execute function public.guard_trainer_profile_identity();

-- ----------------------------------------------------------------------------
-- 4) Personal antigo (sem CPF) registra o CPF no onboarding
-- ----------------------------------------------------------------------------
-- Devolve status em texto (sem exceção) para que a tentativa fique registrada e o limite de
-- tentativas funcione: 'ok' | 'invalido' | 'consentimento' | 'duplicado' | 'ja_registrado' |
-- 'limite' | 'nao_permitido'. O limite (5 falhas em 24 h) dificulta enumerar CPFs alheios.
create table if not exists public.cpf_registration_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  result text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists cpf_registration_attempts_user_idx
  on public.cpf_registration_attempts (user_id, attempted_at desc);

alter table public.cpf_registration_attempts enable row level security;
-- Sem políticas: só funções SECURITY DEFINER e o admin (service_role) acessam.
revoke all on public.cpf_registration_attempts from anon, authenticated;

create or replace function public.register_my_cpf(p_cpf text, p_consent boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_result text;
begin
  if v_uid is null
     or not exists (select 1 from public.profiles p where p.id = v_uid and p.role = 'personal') then
    return 'nao_permitido';
  end if;

  if exists (select 1 from public.profile_sensitive ps where ps.user_id = v_uid) then
    return 'ja_registrado';
  end if;

  if (
    select count(*) from public.cpf_registration_attempts a
    where a.user_id = v_uid and a.result <> 'ok' and a.attempted_at > now() - interval '24 hours'
  ) >= 5 then
    return 'limite';
  end if;

  if not public.is_valid_cpf(v_cpf) then
    v_result := 'invalido';
  elsif not coalesce(p_consent, false) then
    v_result := 'consentimento';
  elsif exists (select 1 from public.profile_sensitive ps where ps.cpf = v_cpf) then
    v_result := 'duplicado';
  else
    begin
      insert into public.profile_sensitive (user_id, cpf, cpf_lgpd_consent, cpf_lgpd_consent_at)
      values (v_uid, v_cpf, true, now());
      v_result := 'ok';
    exception when unique_violation then
      v_result := 'duplicado';
    end;
  end if;

  insert into public.cpf_registration_attempts (user_id, result) values (v_uid, v_result);
  return v_result;
end;
$$;

revoke execute on function public.register_my_cpf(text, boolean) from public, anon;
grant execute on function public.register_my_cpf(text, boolean) to authenticated;

-- ----------------------------------------------------------------------------
-- 5) Teste manual (SQL Editor) — rode dentro de transação e desfaça no fim:
--   begin;
--   select public.is_valid_cref_format('012345-G/SP');  -- true
--   select public.is_valid_cref_format('000000');       -- false
--   select public.is_valid_cref_format('12345-X/ZZ');   -- false
--   select public.normalize_cref(' cref 12345 g / sp'); -- 12345-G/SP
--   insert into auth.users (id, email, raw_user_meta_data)
--   values (gen_random_uuid(), 't1@teste.invalid',
--     '{"role":"personal","cpf":"11111111111","cpf_consent":"true","cref":"1234-G/SP"}');
--   -- esperado: CPF_INVALIDO
--   rollback;
-- ============================================================================
