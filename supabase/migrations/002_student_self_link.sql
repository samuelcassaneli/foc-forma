-- ============================================================================
-- FOC Forma — Migração 002: Vínculo automático do aluno ao confirmar e-mail
-- Executar no SQL Editor do Supabase (projeto sfeqenjhqnktidqnacvg).
-- ============================================================================

-- Quando o personal cadastra um aluno (e-mail) e o aluno confirma o próprio
-- cadastro no Supabase Auth, esta função vincula automaticamente students.user_id
-- se o e-mail autenticado coincidir com o e-mail cadastrado pelo personal.
create or replace function public.link_student_self_by_email()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_student_id uuid;
begin
  if v_uid is null or v_email = '' then
    return null;
  end if;

  -- Já vinculado?
  select id into v_student_id
  from public.students
  where user_id = v_uid
  limit 1;

  if v_student_id is not null then
    return v_student_id;
  end if;

  -- Vincula pelo e-mail verificado no JWT
  update public.students
  set user_id = v_uid,
      updated_at = now()
  where lower(email) = v_email
    and user_id is null
  returning id into v_student_id;

  return v_student_id;
end;
$$;

grant execute on function public.link_student_self_by_email() to authenticated;
