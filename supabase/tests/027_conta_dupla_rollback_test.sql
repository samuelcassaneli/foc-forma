-- Teste da migração 027 (conta dupla) em transação desfeita: termina com RAISE (rollback),
-- zero resíduo. Rodar como postgres (SQL Editor / Management API). Caso 11 depende do RLS de
-- profiles (o usuário só vê a própria linha), então lá aparece FALHOU sem ser defeito.
do $$
declare
  p uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
  r text := '';
  v_st uuid;
  v_st2 uuid;
  v_tok text;
  v_id uuid;
  n int;
begin
  insert into auth.users (id, email, email_confirmed_at, aud, role, raw_user_meta_data)
  values (p, 'zz-dual-p@teste.invalid', now(), 'authenticated', 'authenticated', '{}'),
         (p2, 'zz-dual-p2@teste.invalid', now(), 'authenticated', 'authenticated', '{}');
  insert into public.profiles (id, role, full_name, email, public_profile_enabled, public_slug)
  values (p, 'personal', 'ZZ Dual P', 'zz-dual-p@teste.invalid', true, 'zz-dual-p-' || substr(p::text,1,6)),
         (p2, 'personal', 'ZZ Dual P2', 'zz-dual-p2@teste.invalid', false, null)
  on conflict (id) do update set role = excluded.role, public_profile_enabled = excluded.public_profile_enabled, public_slug = excluded.public_slug;
  insert into public.trainer_subscriptions (trainer_id, status, plan_code, monthly_amount_cents, current_period_end)
  values (p, 'cortesia', 'cortesia_admin', 0, null), (p2, 'cortesia', 'cortesia_admin', 0, null);

  -- como P
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin
    insert into public.students (trainer_id, user_id, full_name, email, phone, status, plan_name, frequency_per_week, goal)
    values (p, p, 'Outro', 'outro@teste.invalid', '', 'ativo', 'x', 3, 'x');
    r := r || '1 FALHOU(vinculou e-mail alheio); ';
  exception when others then r := r || '1 ok(' || split_part(sqlerrm, ':', 1) || '); ';
  end;

  insert into public.students (trainer_id, user_id, full_name, email, phone, status, plan_name, frequency_per_week, goal, invite_token, invite_status)
  values (p, p, 'ZZ Dual P', 'ZZ-Dual-P@teste.invalid', '', 'ativo', 'x', 3, 'x', null, 'ativo')
  returning id into v_st;
  r := r || '2 ok(auto-vinculo); ';

  begin
    insert into public.student_payments (trainer_id, student_id, reference_month, description, amount_cents, due_date, status)
    values (p, v_st, '2026-12', 'x', 100, current_date, 'pendente');
    r := r || '3 FALHOU(auto-cobranca); ';
  exception when others then r := r || '3 ok(' || split_part(sqlerrm, ':', 1) || '); ';
  end;

  begin
    perform public.solicitar_consultoria(p, now() + interval '2 days', 'online', 'teste consigo');
    r := r || '4 FALHOU; ';
  exception when others then r := r || '4 ok(' || split_part(sqlerrm, ':', 1) || '); ';
  end;

  begin
    perform public.personal_agendar_consultoria(v_st, now() + interval '2 days', 'online', 'teste consigo', 'https://meet.google.com/abc-defg-hij', null, 30);
    r := r || '5 FALHOU; ';
  exception when others then r := r || '5 ok(' || split_part(sqlerrm, ':', 1) || '); ';
  end;

  -- P convida P2 (e-mail de terceiro): convite normal
  insert into public.students (trainer_id, full_name, email, phone, status, plan_name, frequency_per_week, goal)
  values (p, 'ZZ Dual P2', 'zz-dual-p2@teste.invalid', '', 'ativo', 'x', 3, 'x')
  returning id, invite_token into v_st2, v_tok;
  select count(*) into n from public.students where id = v_st2 and user_id is null and invite_status = 'pendente';
  r := r || '6 ' || case when n = 1 and v_tok is not null then 'ok(convite pendente)' else 'FALHOU' end || '; ';

  -- P2 (personal) aceita o convite e vira aluno de P
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', p2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.accept_student_invite(v_tok);
  select count(*) into n from public.students where id = v_st2 and user_id = p2;
  r := r || '7 ' || case when n = 1 then 'ok(personal aceitou convite)' else 'FALHOU' end || '; ';

  v_id := public.solicitar_consultoria(p, now() + interval '2 days', 'online', 'consultoria como aluno');
  r := r || '8 ok(personal-aluno pediu consultoria); ';

  -- P2 como aluno vê só a própria ficha de aluno de P (nenhuma outra ficha de P)
  select count(*) into n from public.students where trainer_id = p;
  r := r || '9 ' || case when n = 1 then 'ok(P2 ve 1 ficha de P)' else 'FALHOU n=' || n end || '; ';

  begin
    insert into public.students (trainer_id, user_id, full_name, email, phone, status, plan_name, frequency_per_week, goal, invite_token, invite_status)
    values (p2, p2, 'ZZ Dual P2', 'zz-dual-p2@teste.invalid', '', 'ativo', 'x', 3, 'x', null, 'ativo');
    r := r || '10 FALHOU(2 fichas); ';
  exception when others then r := r || '10 ok(' || left(sqlerrm, 60) || '); ';
  end;

  -- papel continua personal
  select count(*) into n from public.profiles where id in (p, p2) and role = 'personal';
  r := r || '11 ' || case when n = 2 then 'ok(role intacto)' else 'FALHOU' end;

  raise exception 'RESULTADO (rollback): %', r;
end $$;
