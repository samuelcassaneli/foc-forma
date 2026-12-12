-- Execute após a migração, na mesma transação. A exceção final desfaz tudo.
do $$
declare
  p uuid := gen_random_uuid(); other_p uuid := gen_random_uuid(); a uuid := gen_random_uuid();
  st uuid; pay uuid; n integer; details record;
begin
  insert into auth.users(id,email,email_confirmed_at,aud,role,raw_user_meta_data) values
    (p,'zz-030-p@teste.invalid',now(),'authenticated','authenticated','{}'),
    (other_p,'zz-030-other@teste.invalid',now(),'authenticated','authenticated','{}'),
    (a,'zz-030-a@teste.invalid',now(),'authenticated','authenticated','{}');
  insert into profiles(id,role,full_name,email) values
    (p,'personal','QA Recebedor','zz-030-p@teste.invalid'),
    (other_p,'personal','QA Outro','zz-030-other@teste.invalid'),
    (a,'aluno','QA Aluno','zz-030-a@teste.invalid')
    on conflict(id) do update set role=excluded.role;
  perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
  set local role authenticated;
  update profiles set pix_key='qa@example.com',pix_receiver_name='QA Pix' where id=p;
  select count(*) into n from profiles where id=p and pix_receiver_name='QA Pix';
  if n<>1 then raise exception 'Cannot save Pix without students'; end if;
  reset role;
  perform set_config('request.jwt.claims','{}',true);
  insert into students(trainer_id,user_id,full_name,email,goal) values(p,a,'QA 030','zz-030-a@teste.invalid','Verificação') returning id into st;
  insert into student_payments(trainer_id,student_id,reference_month,description,amount_cents,due_date,status)
    values(p,st,'2026-12','QA 030',35099,'2026-12-20','pendente') returning id into pay;
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  set local role authenticated;
  select * into details from list_payment_pix_details() where payment_id=pay;
  if details.pix_key is distinct from 'qa@example.com' or details.receiver_name is distinct from 'QA Pix' then raise exception 'Student cannot read Pix'; end if;
  update profiles set pix_receiver_name='Intruso' where id=p;
  get diagnostics n = row_count;
  if n<>0 then raise exception 'Student changed trainer settings'; end if;
  reset role;
  update student_payments set pix_key='legacy@example.com' where id=pay;
  perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
  set local role authenticated;
  select * into details from list_payment_pix_details() where payment_id=pay;
  if details.pix_key is distinct from 'legacy@example.com' then raise exception 'Legacy payment key changed'; end if;
  reset role;
  perform set_config('request.jwt.claims',json_build_object('sub',other_p,'role','authenticated')::text,true);
  set local role authenticated;
  select count(*) into n from list_payment_pix_details() where payment_id=pay;
  if n<>0 then raise exception 'Other trainer read Pix'; end if;
  reset role;
  if has_function_privilege('anon','public.list_payment_pix_details()','execute') then raise exception 'Anonymous RPC allowed'; end if;
  raise exception 'FOC_030_TEST_OK: save without students, student read, trainer edit isolated, legacy key preserved, unrelated trainer and anonymous denied; all fixtures rolled back';
end;
$$;
