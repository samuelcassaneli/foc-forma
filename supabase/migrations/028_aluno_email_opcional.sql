-- ============================================================================
-- FOC Forma — Migração 028: aluno sem e-mail no cadastro (SIMPLIFICACAO-SPEC, Fase 1)
-- ============================================================================
-- Decisão do Samuel (11/dez/2026): o personal cadastra o aluno só com nome + WhatsApp. O e-mail
-- é opcional; sem ele o aluno fica gerenciado pelo personal e o convite pode ir depois pelo link
-- (WhatsApp/QR).
--   * students.email aceita NULL. O índice único (trainer_id, lower(email)) já é parcial
--     (WHERE email IS NOT NULL), então vários alunos sem e-mail convivem.
--   * Aceite do convite: ficha COM e-mail continua exigindo o mesmo e-mail confirmado da conta
--     (sem mudança). Ficha SEM e-mail aceita quem abrir o link secreto (token de 32 hex, expira
--     em 30 dias) já logado com e-mail confirmado; a ficha recebe esse e-mail. O vínculo segue
--     só com aceite explícito (M7) e a guarda de students.user_id (027) continua valendo.
--   * Conflitos (conta que já é aluna, e-mail já usado em outra ficha do mesmo personal) não
--     vinculam: a função devolve NULL e o app explica.
-- Idempotente.
-- ============================================================================

alter table public.students alter column email drop not null;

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
  select lower(email) into v_email from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_email is null or p_token is null or btrim(p_token) = '' then
    return null;
  end if;
  select s.id into v_student_id
  from public.students s
  where s.invite_token = p_token
    and (s.user_id is null or s.user_id = v_uid)
    and (s.email is null or lower(s.email) = v_email)
    and (s.user_id = v_uid or s.invite_expires_at is null or s.invite_expires_at > now())
  limit 1;
  if v_student_id is null then
    return null;
  end if;
  begin
    update public.students
    set user_id = v_uid,
        email = coalesce(email, v_email),
        invite_status = 'ativo'
    where id = v_student_id;
  exception when unique_violation then
    return null;
  end;
  return v_student_id;
end;
$$;
revoke all on function public.accept_student_invite(text) from public, anon;
grant execute on function public.accept_student_invite(text) to authenticated;
