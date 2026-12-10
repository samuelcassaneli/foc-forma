-- ============================================================================
-- FOC Forma — Migração 020: itens baixos da auditoria (convites, defaults, RLS, legado)
-- ============================================================================
-- Requer 005, 006, 009 e 018. Idempotente.
--
-- 1) Convites expiram em 30 dias (a UI já dizia que expiravam). Novo link renova o prazo.
-- 2) Default herdado da 006 (status 'trial', valor 0) trocado por 'pendente' / R$ 39,90.
-- 3) trainer_subscriptions: o admin só LÊ direto; toda escrita passa pelas RPCs (008) ou pela
--    Edge Function (service role). Fecha também a lacuna "guarda de cortesia não cobre INSERT".
-- 4) Personal legado sem CPF (conta criada antes da 009, sem perfil) travava no login: o perfil
--    pode ser criado sem CPF e o onboarding exige o CPF (register_my_cpf). CREF só é validado
--    na criação se vier preenchido; virar personal continua exigindo CPF.
-- ============================================================================

-- 1) Expiração de convites -----------------------------------------------------
alter table public.students add column if not exists invite_expires_at timestamptz;

update public.students
set invite_expires_at = coalesce(invited_at, created_at) + interval '30 days'
where invite_expires_at is null and user_id is null and invite_token is not null;

create or replace function public.set_invite_expiry()
returns trigger
language plpgsql
as $$
begin
  if new.invite_token is not null and new.user_id is null
     and (tg_op = 'INSERT'
          or new.invite_token is distinct from old.invite_token
          or new.invited_at is distinct from old.invited_at) then
    new.invite_expires_at := now() + interval '30 days';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_invite_expiry on public.students;
create trigger trg_set_invite_expiry
  before insert or update of invite_token, invited_at on public.students
  for each row
  execute function public.set_invite_expiry();

create or replace function public.get_student_invite(p_token text)
returns table (
  student_id uuid, student_name text, student_email text, goal text, plan_name text,
  invite_status text, trainer_id uuid, trainer_name text, trainer_cref text, trainer_city text,
  trainer_specialties text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id, s.full_name, s.email, s.goal, s.plan_name, s.invite_status,
    p.id, p.full_name, p.cref, p.city, coalesce(p.specialties, '{}'::text[])
  from public.students s
  join public.profiles p on p.id = s.trainer_id
  where s.invite_token = p_token
    and (s.invite_status = 'ativo' or s.invite_expires_at is null or s.invite_expires_at > now())
  limit 1;
$$;

create or replace function public.accept_student_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_student_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;
  select email into v_email from auth.users where id = v_uid;
  select s.id into v_student_id
  from public.students s
  where s.invite_token = p_token
    and (s.user_id is null or s.user_id = v_uid)
    and lower(s.email) = lower(coalesce(v_email, ''))
    and (s.user_id = v_uid or s.invite_expires_at is null or s.invite_expires_at > now())
  limit 1;
  if v_student_id is null then
    return null;
  end if;
  update public.students
  set user_id = v_uid,
      invite_status = 'ativo'
  where id = v_student_id;
  return v_student_id;
end;
$$;

create or replace function public.list_my_pending_invites()
returns table (
  student_id uuid,
  invite_token text,
  trainer_name text,
  trainer_city text,
  invited_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    return;
  end if;
  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    return;
  end if;
  return query
  select s.id, s.invite_token::text, p.full_name::text, p.city::text, s.invited_at
  from public.students s
  join public.profiles p on p.id = s.trainer_id
  where lower(s.email) = v_email
    and s.user_id is null
    and s.invite_token is not null
    and coalesce(s.invite_status, 'pendente') = 'pendente'
    and (s.invite_expires_at is null or s.invite_expires_at > now())
  order by s.created_at desc
  limit 10;
end;
$$;

-- 2) Defaults da assinatura ----------------------------------------------------
alter table public.trainer_subscriptions alter column status set default 'pendente';
alter table public.trainer_subscriptions alter column monthly_amount_cents set default 3990;

-- 3) Admin só lê trainer_subscriptions direto ----------------------------------
drop policy if exists "trainer_subscriptions_admin_all" on public.trainer_subscriptions;
drop policy if exists "trainer_subscriptions_admin_select" on public.trainer_subscriptions;
create policy "trainer_subscriptions_admin_select" on public.trainer_subscriptions
  for select using (public.is_admin());
revoke insert, update, delete on public.trainer_subscriptions from authenticated;

-- 4) Personal legado sem CPF consegue entrar (onboarding exige o CPF) ----------
create or replace function public.guard_trainer_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_changed boolean := tg_op = 'UPDATE' and old.role is distinct from new.role;
begin
  if new.role <> 'personal' then
    return new;
  end if;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Perfil de conta antiga (sem perfil): CREF só se informado; CPF fica para o onboarding
    if new.cref is not null and btrim(new.cref) <> '' then
      if not public.is_valid_cref_format(new.cref) then
        raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.' using errcode = '23514';
      end if;
      new.cref := public.normalize_cref(new.cref);
    else
      new.cref := null;
    end if;
    return new;
  end if;

  if v_role_changed or new.cref is distinct from old.cref then
    if not public.is_valid_cref_format(new.cref) then
      raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.' using errcode = '23514';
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
