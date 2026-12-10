-- ============================================================================
-- FOC Forma — Migração 017: carga do check-in nunca negativa (M1 da auditoria)
-- ============================================================================
-- O app já valida; o banco garante. NOT VALID + VALIDATE para não travar a tabela. Idempotente.
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'workout_checkins_load_nonnegative'
  ) then
    alter table public.workout_checkins
      add constraint workout_checkins_load_nonnegative
      check (actual_load_kg is null or actual_load_kg >= 0) not valid;
  end if;
end $$;

alter table public.workout_checkins validate constraint workout_checkins_load_nonnegative;
