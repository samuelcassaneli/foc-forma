-- ============================================================================
-- FOC Forma — Migração 018: vínculo aluno-personal só com aceite explícito + ajustes
-- ============================================================================
-- M7 (decisão de produto, auditoria): o aluno do cadastro grátis era vinculado sozinho a um
-- personal só porque o e-mail batia com um cadastro feito pelo personal (002). Agora nenhum
-- vínculo acontece sem o aluno aceitar: link_student_self_by_email só devolve o vínculo que já
-- existe, e list_my_pending_invites mostra os convites do próprio e-mail (confirmado) para o
-- aluno aceitar pelo app (accept_student_invite, 005).
-- M6: um e-mail de aluno por personal (o vínculo por e-mail quebrava com 2 linhas iguais).
-- M9: trainer_subscriptions.cancelled_at para relatórios de receita/churn.
-- Idempotente.
-- ============================================================================

-- M7 ------------------------------------------------------------------------
create or replace function public.link_student_self_by_email()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_student_id uuid;
begin
  if v_uid is null then
    return null;
  end if;
  -- Só devolve o vínculo já existente. Vincular exige aceitar o convite (accept_student_invite).
  select id into v_student_id
  from public.students
  where user_id = v_uid
  order by created_at
  limit 1;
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
  -- Só e-mail confirmado: ninguém vê convites de um e-mail que não comprovou ter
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
  order by s.created_at desc
  limit 10;
end;
$$;

revoke execute on function public.list_my_pending_invites() from public, anon;
grant execute on function public.list_my_pending_invites() to authenticated;

-- M6 ------------------------------------------------------------------------
create unique index if not exists students_trainer_email_uidx
  on public.students (trainer_id, lower(email))
  where email is not null;

-- M9 ------------------------------------------------------------------------
alter table public.trainer_subscriptions
  add column if not exists cancelled_at timestamptz;
