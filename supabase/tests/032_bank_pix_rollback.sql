-- Fictitious fixtures only. Final exception rolls back migration + fixtures.
do $$
declare p uuid:=gen_random_uuid(); other_p uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); st uuid; pay uuid; n integer; path text; code text:='00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
begin
 if not public.valid_bank_pix(code) or public.valid_bank_pix(code || 'X') or public.valid_bank_pix('garbage') then raise exception 'CRC validation broken';end if;
 if public.valid_bank_pix('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070103ABC6304ABC7') then raise exception 'Missing txid accepted';end if;
 insert into auth.users(id,email,email_confirmed_at,aud,role,raw_user_meta_data) values
 (p,'zz-032-p@teste.invalid',now(),'authenticated','authenticated','{}'),
 (other_p,'zz-032-other@teste.invalid',now(),'authenticated','authenticated','{}'),
 (a,'zz-032-a@teste.invalid',now(),'authenticated','authenticated','{}');
 insert into profiles(id,role,full_name,email) values
 (p,'personal','QA Recebedor','zz-032-p@teste.invalid'),(other_p,'personal','QA Outro','zz-032-other@teste.invalid'),(a,'aluno','QA Aluno','zz-032-a@teste.invalid') on conflict(id) do update set role=excluded.role;
 insert into students(trainer_id,user_id,full_name,email,goal) values(p,a,'QA 032','zz-032-a@teste.invalid','Verificação') returning id into st;
 insert into student_payments(trainer_id,student_id,reference_month,description,amount_cents,due_date,status) values(p,st,'2026-12','QA 032',35099,'2026-12-20','pendente') returning id into pay;
 path:=p::text || '/' || gen_random_uuid()::text || '.png';
 perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);set local role authenticated;
 insert into storage.objects(bucket_id,name) values('bank-pix',path);
 insert into trainer_bank_pix(trainer_id,mode,image_path,payload) values(p,'bank',path,code);
 begin
  update trainer_bank_pix set payload='invalid' where trainer_id=p;
  raise exception 'Invalid QR accepted';
 exception when check_violation then null;end;
 begin
  update trainer_bank_pix set image_path=other_p::text || '/' || gen_random_uuid()::text || '.png' where trainer_id=p;
  raise exception 'Foreign path accepted';
 exception when check_violation then null;end;
 select count(*) into n from storage.objects where bucket_id='bank-pix' and name=path;
 if n<>1 then raise exception 'Owner cannot read image';end if;
 reset role;
 perform set_config('request.jwt.claims',json_build_object('sub',other_p,'role','authenticated')::text,true);set local role authenticated;
 select count(*) into n from trainer_bank_pix where trainer_id=p;if n<>0 then raise exception 'Other trainer reads settings';end if;
 select count(*) into n from storage.objects where bucket_id='bank-pix' and name=path;if n<>0 then raise exception 'Other trainer reads image';end if;
 select count(*) into n from list_payment_pix_details() where payment_id=pay;if n<>0 then raise exception 'Other trainer reads payload';end if;
 begin
  insert into storage.objects(bucket_id,name) values('bank-pix',p::text || '/' || gen_random_uuid()::text || '.png');raise exception 'Foreign upload accepted';
 exception when insufficient_privilege then null;end;
 reset role;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);set local role authenticated;
 select count(*) into n from trainer_bank_pix where trainer_id=p;if n<>0 then raise exception 'Student reads settings directly';end if;
 select count(*) into n from list_payment_pix_details() where payment_id=pay and bank_qr_payload=code;if n<>1 then raise exception 'Student missing QR';end if;
 select count(*) into n from storage.objects where bucket_id='bank-pix' and name=path;if n<>1 then raise exception 'Student cannot read assigned QR';end if;
 update trainer_bank_pix set mode='system' where trainer_id=p;get diagnostics n=row_count;if n<>0 then raise exception 'Student changed settings';end if;
 reset role;
 update trainer_bank_pix set mode='system' where trainer_id=p;
 perform set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);set local role authenticated;
 select count(*) into n from storage.objects where bucket_id='bank-pix' and name=path;if n<>0 then raise exception 'Student reads disabled QR';end if;
 select count(*) into n from list_payment_pix_details() where payment_id=pay and bank_qr_payload is null;if n<>1 then raise exception 'Disabled QR payload exposed';end if;
 reset role;
 if has_function_privilege('anon','public.list_payment_pix_details()','execute') or has_table_privilege('anon','public.trainer_bank_pix','select') then raise exception 'Anonymous allowed';end if;
 if (select public from storage.buckets where id='bank-pix') then raise exception 'Public bucket';end if;
 raise exception 'FOC_032_TEST_OK: CRC, owner, foreign trainer, student scope, disabled QR, anonymous, private bucket; migration and fixtures rolled back';
end; $$;
