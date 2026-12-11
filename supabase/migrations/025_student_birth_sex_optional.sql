-- ============================================================================
-- FOC Forma — Migração 025: nunca inventar nascimento/sexo do aluno (F5)
-- ============================================================================
-- Decisão do Samuel (11/dez/2026): o app não preenche dado do aluno com valor inventado.
--   * students.birth_date e students.sex passam a aceitar NULL (vazio = ainda não informado).
--     Antes eram NOT NULL e o app gravava 1995-01-01 / 'F' ao criar aluno pela consultoria e
--     pelo "Quero treinar com ele".
--   * O PRÓPRIO aluno informa nascimento e sexo no onboarding. Aluno ainda sem personal guarda
--     em profiles.birth_date / profiles.sex (só ele lê e grava, pela RLS de profiles).
--   * Quando o aluno se vincula a um personal (aceite do convite), o que ele já informou no
--     perfil é copiado para a ficha do aluno, só onde a ficha está vazia.
-- Idempotente.
-- ============================================================================

alter table public.students alter column birth_date drop not null;
alter table public.students alter column sex drop not null;

alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists sex text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_sex_check') then
    alter table public.profiles add constraint profiles_sex_check check (sex is null or sex in ('M', 'F'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_birth_date_check') then
    alter table public.profiles add constraint profiles_birth_date_check
      check (birth_date is null or (birth_date > date '1900-01-01' and birth_date <= current_date));
  end if;
end $$;

-- Vínculo do aluno (user_id preenchido): completa nascimento/sexo vazios com o que ele informou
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
  select p.birth_date, p.sex into v_birth, v_sex from public.profiles p where p.id = new.user_id;
  new.birth_date := coalesce(new.birth_date, v_birth);
  new.sex := coalesce(new.sex, v_sex);
  return new;
end;
$$;
revoke all on function public.fill_student_birth_sex_from_profile() from public, anon, authenticated;

drop trigger if exists trg_fill_student_birth_sex on public.students;
create trigger trg_fill_student_birth_sex
  before insert or update of user_id on public.students
  for each row execute function public.fill_student_birth_sex_from_profile();
