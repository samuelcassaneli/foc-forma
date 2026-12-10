-- ============================================================================
-- FOC Forma — Migração 015: salvar ficha de treino de forma atômica (RPC save_workout_plan)
-- ============================================================================
-- A5/A6 (auditoria): o cliente salvava a ficha em vários passos sem transação — no update apagava
-- TODAS as divisões e reinseria. Se falhasse no meio, a ficha ficava destruída. Pior: como
-- workout_checkins referencia workout_days/workout_exercises com ON DELETE CASCADE, cada edição
-- apagava o histórico de check-ins do aluno. E o lote podia deixar 2 fichas ativas.
--
-- Agora tudo roda numa única função (uma transação):
--   - valida dono do aluno e o conteúdo (título, >= 1 divisão, >= 1 exercício por divisão,
--     séries >= 1, carga >= 0, descanso >= 15 s);
--   - atualiza divisões/exercícios NO LUGAR pelos ids existentes (histórico preservado), insere
--     os novos e apaga só o que foi removido;
--   - ficha ativa desativa as outras fichas ativas do mesmo aluno.
-- Idempotente.
-- ============================================================================

create or replace function public.save_workout_plan(p_plan jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_student uuid;
  v_plan uuid;
  v_active boolean := coalesce((p_plan ->> 'active')::boolean, true);
  v_title text := trim(coalesce(p_plan ->> 'title', ''));
  v_day jsonb;
  v_day_idx bigint;
  v_day_id uuid;
  v_ex jsonb;
  v_ex_idx bigint;
  v_ex_id uuid;
  v_keep_days uuid[] := '{}';
  v_keep_ex uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = '42501';
  end if;

  if coalesce(p_plan ->> 'student_id', '') !~ v_uuid_re then
    raise exception 'FICHA_INVALIDA: aluno inválido.' using errcode = '22023';
  end if;
  v_student := (p_plan ->> 'student_id')::uuid;
  if not exists (select 1 from public.students s where s.id = v_student and s.trainer_id = v_uid) then
    raise exception 'FICHA_ALUNO: o aluno não pertence a este personal.' using errcode = '42501';
  end if;

  -- SECURITY DEFINER ignora o RLS: reaplica o paywall (política RESTRICTIVE da 007)
  if not public.has_active_trainer_subscription() then
    raise exception 'ASSINATURA_INATIVA: ative sua assinatura para salvar fichas.' using errcode = '42501';
  end if;

  -- Validação do conteúdo (espelha a validação do app)
  if v_title = '' then
    raise exception 'FICHA_INVALIDA: informe o título da ficha.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_plan -> 'days') <> 'array' or jsonb_array_length(p_plan -> 'days') = 0 then
    raise exception 'FICHA_INVALIDA: a ficha precisa de pelo menos uma divisão.' using errcode = '22023';
  end if;
  for v_day in select value from jsonb_array_elements(p_plan -> 'days') loop
    if jsonb_typeof(v_day -> 'exercises') <> 'array' or jsonb_array_length(v_day -> 'exercises') = 0 then
      raise exception 'FICHA_INVALIDA: cada divisão precisa de pelo menos um exercício.' using errcode = '22023';
    end if;
    for v_ex in select value from jsonb_array_elements(v_day -> 'exercises') loop
      if coalesce((v_ex ->> 'sets')::numeric, 0) < 1
         or coalesce((v_ex ->> 'load_kg')::numeric, 0) < 0
         or coalesce((v_ex ->> 'rest_seconds')::numeric, 60) < 15
         or coalesce(v_ex ->> 'exercise_id', '') !~ v_uuid_re then
        raise exception 'FICHA_INVALIDA: confira séries (mín. 1), carga (mín. 0) e descanso (mín. 15 s).'
          using errcode = '22023';
      end if;
    end loop;
  end loop;

  -- Ficha: atualiza a existente (do mesmo personal e aluno) ou cria
  if coalesce(p_plan ->> 'id', '') ~ v_uuid_re then
    select wp.id into v_plan from public.workout_plans wp
    where wp.id = (p_plan ->> 'id')::uuid and wp.trainer_id = v_uid and wp.student_id = v_student;
  end if;

  if v_plan is null then
    insert into public.workout_plans (trainer_id, student_id, title, objective, active, starts_at, ends_at)
    values (
      v_uid, v_student, v_title, coalesce(p_plan ->> 'objective', ''), v_active,
      coalesce(nullif(p_plan ->> 'starts_at', '')::date, current_date),
      nullif(p_plan ->> 'ends_at', '')::date
    )
    returning id into v_plan;
  else
    update public.workout_plans set
      title = v_title,
      objective = coalesce(p_plan ->> 'objective', ''),
      active = v_active,
      starts_at = coalesce(nullif(p_plan ->> 'starts_at', '')::date, starts_at),
      ends_at = nullif(p_plan ->> 'ends_at', '')::date,
      updated_at = now()
    where id = v_plan;
  end if;

  -- Uma ficha ativa por aluno
  if v_active then
    update public.workout_plans set active = false, updated_at = now()
    where student_id = v_student and trainer_id = v_uid and id <> v_plan and active;
  end if;

  -- Divisões e exercícios: atualiza no lugar pelos ids existentes, insere os novos
  for v_day, v_day_idx in select value, ordinality from jsonb_array_elements(p_plan -> 'days') with ordinality loop
    v_day_id := null;
    if coalesce(v_day ->> 'id', '') ~ v_uuid_re then
      select wd.id into v_day_id from public.workout_days wd
      where wd.id = (v_day ->> 'id')::uuid and wd.plan_id = v_plan;
    end if;

    if v_day_id is null then
      insert into public.workout_days (plan_id, code, name, weekday_hint, sort_order)
      values (v_plan, coalesce(v_day ->> 'code', 'A'), coalesce(v_day ->> 'name', ''),
              nullif(v_day ->> 'weekday_hint', ''), v_day_idx - 1)
      returning id into v_day_id;
    else
      update public.workout_days set
        code = coalesce(v_day ->> 'code', code),
        name = coalesce(v_day ->> 'name', name),
        weekday_hint = nullif(v_day ->> 'weekday_hint', ''),
        sort_order = v_day_idx - 1
      where id = v_day_id;
    end if;
    v_keep_days := v_keep_days || v_day_id;

    for v_ex, v_ex_idx in select value, ordinality from jsonb_array_elements(v_day -> 'exercises') with ordinality loop
      v_ex_id := null;
      if coalesce(v_ex ->> 'id', '') ~ v_uuid_re then
        select we.id into v_ex_id from public.workout_exercises we
        where we.id = (v_ex ->> 'id')::uuid and we.workout_day_id = v_day_id;
      end if;

      if v_ex_id is null then
        insert into public.workout_exercises
          (workout_day_id, exercise_id, sort_order, sets, reps, load_kg, rest_seconds, notes)
        values (
          v_day_id, (v_ex ->> 'exercise_id')::uuid, v_ex_idx - 1,
          (v_ex ->> 'sets')::int, coalesce(v_ex ->> 'reps', ''),
          coalesce((v_ex ->> 'load_kg')::numeric, 0), coalesce((v_ex ->> 'rest_seconds')::int, 60),
          nullif(v_ex ->> 'notes', '')
        )
        returning id into v_ex_id;
      else
        update public.workout_exercises set
          exercise_id = (v_ex ->> 'exercise_id')::uuid,
          sort_order = v_ex_idx - 1,
          sets = (v_ex ->> 'sets')::int,
          reps = coalesce(v_ex ->> 'reps', ''),
          load_kg = coalesce((v_ex ->> 'load_kg')::numeric, 0),
          rest_seconds = coalesce((v_ex ->> 'rest_seconds')::int, 60),
          notes = nullif(v_ex ->> 'notes', '')
        where id = v_ex_id;
      end if;
      v_keep_ex := v_keep_ex || v_ex_id;
    end loop;
  end loop;

  -- Remove só o que saiu da ficha
  delete from public.workout_exercises
  where workout_day_id = any (v_keep_days) and not (id = any (v_keep_ex));
  delete from public.workout_days
  where plan_id = v_plan and not (id = any (v_keep_days));

  return v_plan;
end;
$$;

revoke execute on function public.save_workout_plan(jsonb) from public, anon;
grant execute on function public.save_workout_plan(jsonb) to authenticated;
