-- ============================================================================
-- FOC Forma — Migração 012: leitura do admin nas divisões e exercícios das fichas
-- ============================================================================
-- O modo "Ver como" do /admin mostra as telas de um personal ou aluno com a sessão do PRÓPRIO
-- admin, somente leitura. A 006 já dá ao admin leitura de workout_plans, mas as divisões
-- (workout_days) e os exercícios da ficha (workout_exercises) só eram legíveis pelo personal
-- dono e pelo aluno — a ficha aparecia vazia. Apenas SELECT; nenhuma escrita é liberada.
-- Idempotente.
-- ============================================================================

drop policy if exists "days_admin_select" on public.workout_days;
create policy "days_admin_select" on public.workout_days
  for select using (public.is_admin());

drop policy if exists "wex_admin_select" on public.workout_exercises;
create policy "wex_admin_select" on public.workout_exercises
  for select using (public.is_admin());
