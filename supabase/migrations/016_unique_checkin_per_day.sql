-- ============================================================================
-- FOC Forma — Migração 016: um check-in por aluno, exercício da ficha e dia
-- ============================================================================
-- A10 (auditoria): sem UNIQUE, duplo clique (ou a fila offline reenviando) criava check-ins
-- duplicados. Remove duplicatas existentes (mantém o mais recente) e cria o índice único que o
-- app usa no upsert (INSERT ... ON CONFLICT DO UPDATE). Idempotente.
-- ============================================================================

delete from public.workout_checkins c
using public.workout_checkins newer
where c.student_id = newer.student_id
  and c.workout_exercise_id = newer.workout_exercise_id
  and c.performed_date = newer.performed_date
  and (newer.created_at, newer.id) > (c.created_at, c.id);

create unique index if not exists workout_checkins_one_per_day_uidx
  on public.workout_checkins (student_id, workout_exercise_id, performed_date);
