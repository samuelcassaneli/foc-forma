-- ============================================================================
-- FOC Forma — Migração 026: cópia de nascimento/sexo só quando o PRÓPRIO aluno se vincula
-- ============================================================================
-- Revisão de segurança da 025: o gatilho copiava profiles.birth_date/sex para qualquer linha de
-- students cujo user_id fosse preenchido — um personal que gravasse o user_id de outro aluno
-- leria nascimento e sexo dele. Agora a cópia só acontece quando quem grava é o próprio aluno
-- (aceite do convite, RPC com auth.uid() = aluno). Idempotente.
-- ============================================================================

create or replace function public.fill_student_birth_sex_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_birth date;
  v_sex text;
begin
  if new.user_id is null or (new.birth_date is not null and new.sex is not null) then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then
    return new;
  end if;
  -- Só o próprio aluno (aceite do convite) leva os dados do perfil para a ficha
  if auth.uid() is distinct from new.user_id then
    return new;
  end if;
  select p.birth_date, p.sex into v_birth, v_sex from public.profiles p where p.id = new.user_id;
  new.birth_date := coalesce(new.birth_date, v_birth);
  new.sex := coalesce(new.sex, v_sex);
  return new;
end;
$$;
revoke all on function public.fill_student_birth_sex_from_profile() from public, anon, authenticated;

-- Vínculo só com aceite (M7): students.user_id só pode ser PREENCHIDO ou TROCADO pelo próprio
-- aluno (RPC de aceite do convite), pelo admin ou pelo servidor (service_role / SQL). O personal
-- não grava o id da conta de outra pessoa na ficha (ele vê esse id nas consultorias). Desvincular
-- (voltar para NULL) continua permitido para o personal dono.
create or replace function public.guard_student_user_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then
    return new;
  end if;
  if auth.uid() is null or auth.uid() = new.user_id or public.is_admin() then
    return new;
  end if;
  raise exception 'VINCULO_SO_COM_ACEITE: o aluno precisa aceitar o convite.' using errcode = '42501';
end;
$$;
revoke all on function public.guard_student_user_link() from public, anon, authenticated;

drop trigger if exists trg_guard_student_user_link on public.students;
create trigger trg_guard_student_user_link
  before insert or update of user_id on public.students
  for each row execute function public.guard_student_user_link();
