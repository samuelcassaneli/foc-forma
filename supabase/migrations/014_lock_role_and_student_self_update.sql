-- ============================================================================
-- FOC Forma — Migração 014: papel só muda pelo admin + aluno só edita os próprios campos
-- ============================================================================
-- A3 (auditoria): a política profiles_update_own (001) deixava o próprio usuário trocar o role
-- (personal <-> aluno) por API direta — furo de paywall. Agora o papel só muda pelo admin
-- (admin_update_user, 008) ou pelo provisionamento do Auth (auth.uid() nulo).
--
-- A4 (auditoria): a política students_self_update_lgpd (001) deixava o aluno alterar qualquer
-- coluna da própria linha (trainer_id, status, plano, próxima avaliação...). Agora o aluno só
-- altera: contato/perfil do onboarding (phone, birth_date, sex, goal), onboarding_* e os
-- consentimentos LGPD; invite_status só pode ir para 'ativo'. O personal dono e o admin
-- continuam com as regras de sempre. Idempotente.
-- ============================================================================

-- A3 ------------------------------------------------------------------------
create or replace function public.guard_profile_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'PAPEL_BLOQUEADO: o papel da conta só pode ser alterado pelo administrador.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_role_change on public.profiles;
create trigger trg_guard_profile_role_change
  before update of role on public.profiles
  for each row
  execute function public.guard_profile_role_change();

-- A4 ------------------------------------------------------------------------
create or replace function public.guard_student_self_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allowed constant text[] := array[
    'phone', 'birth_date', 'sex', 'goal',
    'onboarding_completed', 'onboarding_completed_at', 'onboarding_data',
    'invite_status',
    'lgpd_health_consent', 'lgpd_health_consent_at',
    'lgpd_photo_consent', 'lgpd_photo_consent_at',
    'updated_at'
  ];
begin
  -- Só se aplica ao próprio aluno editando a própria linha (personal dono, admin, service role
  -- e RPCs de vínculo com user_id ainda nulo seguem as regras normais).
  if auth.uid() is null
     or old.user_id is null
     or auth.uid() <> old.user_id
     or auth.uid() = old.trainer_id
     or public.is_admin() then
    return new;
  end if;

  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    raise exception 'ALUNO_CAMPO_BLOQUEADO: o aluno só pode alterar os próprios dados de contato, onboarding e consentimentos.'
      using errcode = '42501';
  end if;

  if new.invite_status is distinct from old.invite_status and new.invite_status <> 'ativo' then
    raise exception 'ALUNO_CAMPO_BLOQUEADO: status do convite inválido.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_student_self_update on public.students;
create trigger trg_guard_student_self_update
  before update on public.students
  for each row
  execute function public.guard_student_self_update();
