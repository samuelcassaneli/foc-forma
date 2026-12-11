-- Teste da migração 028 (aluno sem e-mail) em transação desfeita: termina com RAISE (rollback),
-- zero resíduo. Rodar como postgres (SQL Editor / Management API).
do $$
declare
  p uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  r text := '';
  v_st uuid; v_st2 uuid; v_tok text; v_tok2 text; v_res uuid; n int;
begin
  insert into auth.users (id, email, email_confirmed_at, aud, role, raw_user_meta_data) values
    (p, 'zz-e28-p@teste.invalid', now(), 'authenticated', 'authenticated', '{}'),
    (a, 'zz-e28-a@teste.invalid', now(), 'authenticated', 'authenticated', '{}'),
    (b, 'zz-e28-b@teste.invalid', now(), 'authenticated', 'authenticated', '{}');
  insert into public.profiles (id, role, full_name, email) values
    (p, 'personal', 'ZZ P', 'zz-e28-p@teste.invalid'),
    (a, 'aluno', 'ZZ A', 'zz-e28-a@teste.invalid'),
    (b, 'aluno', 'ZZ B', 'zz-e28-b@teste.invalid')
  on conflict (id) do update set role = excluded.role;
  insert into public.trainer_subscriptions (trainer_id, status, plan_code, monthly_amount_cents)
  values (p, 'cortesia', 'cortesia_admin', 0);

  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.students (trainer_id, full_name, email, phone, status, plan_name, frequency_per_week, goal)
  values (p, 'Sem Email 1', null, '(11) 99999-0001', 'ativo', 'x', 3, 'x') returning id, invite_token into v_st, v_tok;
  insert into public.students (trainer_id, full_name, email, phone, status, plan_name, frequency_per_week, goal)
  values (p, 'Sem Email 2', null, '(11) 99999-0002', 'ativo', 'x', 3, 'x') returning id, invite_token into v_st2, v_tok2;
  r := r || '1 ok(2 alunos sem e-mail); ';
  begin
    update public.students set user_id = p where id = v_st;
    r := r || '2 FALHOU(personal vinculou ficha sem e-mail a si); ';
  exception when others then r := r || '2 ok(' || split_part(sqlerrm, ':', 1) || '); ';
  end;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.accept_student_invite(v_tok);
  reset role;
  select count(*) into n from public.students where id = v_st and user_id = a and email = 'zz-e28-a@teste.invalid' and invite_status = 'ativo';
  r := r || '3 ' || case when v_res = v_st and n = 1 then 'ok(aceite sem e-mail grava e-mail da conta)' else 'FALHOU' end || '; ';

  -- A já é aluno: aceitar o 2º convite não vincula (user_id UNIQUE) e não estoura erro
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.accept_student_invite(v_tok2);
  r := r || '4 ' || case when v_res is null then 'ok(sem 2ª ficha)' else 'FALHOU' end || '; ';
  reset role;

  -- B tenta reaproveitar o 1º convite (já aceito por A): nada
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.accept_student_invite(v_tok);
  r := r || '5 ' || case when v_res is null then 'ok(convite usado nao serve a outro)' else 'FALHOU' end || '; ';
  -- convite COM e-mail de outra pessoa continua travado
  reset role;
  update public.students set email = 'outra@teste.invalid' where id = v_st2;
  set local role authenticated;
  v_res := public.accept_student_invite(v_tok2);
  r := r || '6 ' || case when v_res is null then 'ok(e-mail travado)' else 'FALHOU' end;

  raise exception 'RESULTADO (rollback): %', r;
end $$;
