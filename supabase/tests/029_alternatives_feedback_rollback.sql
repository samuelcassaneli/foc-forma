-- Run after migration in the SAME transaction; intentional exception rolls back all fixtures.
do $$
declare
  p uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); a uuid := gen_random_uuid();
  st uuid; ex uuid; pl uuid; day uuid; wex uuid; payload jsonb; n int;
begin
  insert into auth.users(id,email,email_confirmed_at,aud,role,raw_user_meta_data) values
    (p,'zz-029-p@teste.invalid',now(),'authenticated','authenticated','{}'),
    (p2,'zz-029-p2@teste.invalid',now(),'authenticated','authenticated','{}'),
    (a,'zz-029-a@teste.invalid',now(),'authenticated','authenticated','{}');
  insert into profiles(id,role,full_name,email) values
    (p,'personal','ZZ 029 P','zz-029-p@teste.invalid'),
    (p2,'personal','ZZ 029 P2','zz-029-p2@teste.invalid'),
    (a,'personal','ZZ 029 A','zz-029-a@teste.invalid')
    on conflict(id) do update set role=excluded.role;
  insert into trainer_subscriptions(trainer_id,status,plan_code,monthly_amount_cents) values
    (p,'cortesia','cortesia_admin',0),(p2,'cortesia','cortesia_admin',0);
  insert into students(trainer_id,user_id,full_name,email,goal) values(p,a,'ZZ 029 Aluno','zz-029-a@teste.invalid','Verificação') returning id into st;
  insert into exercises(trainer_id,name_pt,muscle_group,equipment) values(p,'ZZ 029 Exercício','Peito','Barra') returning id into ex;
  payload := jsonb_build_object('student_id',st,'title','ZZ 029 Ficha','days',jsonb_build_array(
    jsonb_build_object('code','A','name','Principal','exercises',jsonb_build_array(jsonb_build_object('exercise_id',ex,'sets',3,'reps','12','rest_seconds',60))),
    jsonb_build_object('code','A-alt','name','Alternativo','alternative_for_code','A','exercises',jsonb_build_array(jsonb_build_object('exercise_id',ex,'sets',2,'reps','10','rest_seconds',60)))
  ));
  perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
  set local role authenticated;
  pl := save_workout_plan(payload);
  select count(*) into n from workout_days where plan_id=pl and alternative_for_code='A';
  if n<>1 then raise exception 'Alternative not persisted'; end if;
  select id into day from workout_days where plan_id=pl and code='A';
  select id into wex from workout_exercises where workout_day_id=day;
  reset role;
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  set local role authenticated;
  insert into workout_checkins(student_id,workout_day_id,workout_exercise_id,exercise_id,completed,actual_load_kg,student_note)
    values(st,day,wex,ex,true,20,'ZZ 029 feedback');
  reset role;
  perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
  set local role authenticated;
  select jsonb_build_object('id',pl,'student_id',st,'title','ZZ 029 Editada','days',jsonb_agg(
    jsonb_build_object('id',d.id,'code',d.code,'name',d.name,'alternative_for_code',d.alternative_for_code,
      'exercises',(select jsonb_agg(jsonb_build_object('id',e.id,'exercise_id',e.exercise_id,'sets',e.sets,'reps',e.reps,'rest_seconds',e.rest_seconds)) from workout_exercises e where e.workout_day_id=d.id))
  )) into payload from workout_days d where d.plan_id=pl;
  perform save_workout_plan(payload);
  select count(*) into n from workout_checkins where student_id=st;
  if n<>1 then raise exception 'Editing deleted checkin history'; end if;
  perform review_workout_feedback(st,current_date,'signature','Resposta teste',false);
  select count(*) into n from workout_feedback_reviews where student_id=st and reply='Resposta teste' and not resolved;
  if n<>1 then raise exception 'Reply not persisted'; end if;
  perform review_workout_feedback(st,current_date,'signature','Resposta teste',true);
  select count(*) into n from workout_feedback_reviews where student_id=st and resolved;
  if n<>1 then raise exception 'Resolve not persisted'; end if;
  begin
    update workout_feedback_reviews set reply='direct' where student_id=st;
    raise exception 'Direct write allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform save_workout_plan(jsonb_set(payload,'{days,0,alternative_for_code}','"missing"'));
    raise exception 'Invalid alternative allowed';
  exception when invalid_parameter_value then null; end;
  reset role;
  perform set_config('request.jwt.claims',json_build_object('sub',p2,'role','authenticated')::text,true);
  set local role authenticated;
  select count(*) into n from workout_feedback_reviews where student_id=st;
  if n<>0 then raise exception 'Other trainer read feedback'; end if;
  begin
    perform review_workout_feedback(st,current_date,'x','Intruso',true);
    raise exception 'Other trainer wrote feedback';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
  set local role authenticated;
  select count(*) into n from workout_feedback_reviews where student_id=st and reply='Resposta teste';
  if n<>1 then raise exception 'Student cannot read reply'; end if;
  begin
    perform review_workout_feedback(st,current_date,'x','Aluno',true);
    raise exception 'Student wrote trainer reply';
  exception when insufficient_privilege then null; end;
  reset role;
  raise exception 'FOC_029_TEST_OK: alternative persistence, invalid link, reply, resolve, direct write denied, other trainer read/write denied, student read/write boundaries; rollback all fixtures';
end;
$$;
