\set ON_ERROR_STOP 0
\set P1 '''00000000-0000-0000-0000-0000000000f1'''
\set P2 '''00000000-0000-0000-0000-0000000000f2'''
\set P3 '''00000000-0000-0000-0000-0000000000f3'''
\set A1 '''00000000-0000-0000-0000-0000000000a1'''
\set A2 '''00000000-0000-0000-0000-0000000000a2'''
\set A3 '''00000000-0000-0000-0000-0000000000a3'''
\set AD '''00000000-0000-0000-0000-0000000000ad'''
insert into auth.users (id,email,email_confirmed_at) values (:P1,'p1@x.com',now()),(:P2,'p2@x.com',now()),(:P3,'p3@x.com',now()),(:A1,'a1@x.com',now()),(:A2,'a2@x.com',now()),(:A3,'a3@x.com',now()),(:AD,'ad@x.com',now());
insert into profiles (id,role,full_name,email,public_profile_enabled) values (:P1,'personal','Paula Um','p1@x.com',true),(:P2,'personal','Pedro Dois','p2@x.com',false),(:P3,'personal','Sem Assinatura','p3@x.com',true),(:A1,'aluno','Ana Um','a1@x.com',false),(:A2,'aluno','Bia Dois','a2@x.com',false),(:A3,'aluno','Caio Tres','a3@x.com',false),(:AD,'admin','Admin','ad@x.com',false);
insert into trainer_subscriptions (trainer_id,status,current_period_end) values (:P1,'ativo',now()+interval '20 days'),(:P2,'cortesia',null),(:P3,'cancelado',null);
insert into students (id,trainer_id,user_id,full_name,email) values ('00000000-0000-0000-0000-0000000005a3',:P2,:A3,'Caio Tres','a3@x.com'),('00000000-0000-0000-0000-0000000005b0',:P2,null,'Sem Conta','sc@x.com');
set role authenticated;

\echo '== 1. aluno novo A1 agenda com P1 (perfil publico) =='
select set_config('test.uid',:A1,false);
select public.solicitar_consultoria(:P1, now()+interval '2 days', 'online', 'hipertrofia, iniciante') as c1 \gset
select status, link_reuniao is null as sem_link, aluno_nome, personal_nome from consultorias where id = :'c1';
\echo '-- recusas esperadas: P3 sem assinatura, P2 sem perfil publico e sem vinculo, horario passado, objetivo vazio, personal tentando solicitar'
select public.solicitar_consultoria(:P3, now()+interval '2 days', 'online', 'teste');
select public.solicitar_consultoria(:P2, now()+interval '2 days', 'online', 'teste');
select public.solicitar_consultoria(:P1, now()+interval '5 minutes', 'online', 'teste');
select public.solicitar_consultoria(:P1, now()+interval '2 days', 'online', '  ');
\echo '-- aluno nao grava direto na tabela'
insert into consultorias (personal_id,aluno_id,aluno_nome,aluno_email,personal_nome,data_hora,modo,objetivo) values (:P1,:A1,'x','x','x',now()+interval '1 day','online','xxx');
update consultorias set status='confirmada', link_reuniao='https://meet.google.com/abc' where id=:'c1';
select status from consultorias where id=:'c1';

\echo '== 2. RLS =='
select set_config('test.uid',:A2,false);
select count(*) as a2_ve_consultoria_de_a1 from consultorias;
select set_config('test.uid',:P2,false);
select count(*) as p2_ve_consultoria_de_p1 from consultorias;
select set_config('test.uid',:AD,false);
select count(*) as admin_ve_todas from consultorias;
select set_config('test.uid','',false);
select count(*) as anonimo_sem_uid from consultorias;

\echo '== 3. P2 nao confirma consultoria de P1; P1 confirma (link invalido recusado, depois https) =='
select set_config('test.uid',:P2,false);
select public.confirmar_consultoria(:'c1','https://meet.google.com/abc-defg-hij',null);
select set_config('test.uid',:P1,false);
select public.confirmar_consultoria(:'c1','javascript:alert(1)',null);
select public.confirmar_consultoria(:'c1','https://meet.google.com/abc-defg-hij',null);
select set_config('test.uid',:A1,false);
select status, link_reuniao from consultorias where id=:'c1';
\echo '-- realizada antes da hora recusada; aluno nao conclui'
select public.concluir_consultoria(:'c1','x');
select set_config('test.uid',:P1,false);
select public.concluir_consultoria(:'c1','x');
\echo '-- simula horario chegando (superuser) e conclui'
reset role;
update consultorias set data_hora = now() - interval '5 minutes' where id=:'c1';
set role authenticated;
select set_config('test.uid',:P1,false);
select public.concluir_consultoria(:'c1','Foco em pernas, 3x semana');
select status, anotacoes_personal, realizada_em is not null as tem_data from consultorias where id=:'c1';
select public.cancelar_consultoria(:'c1');

\echo '== 4. recusa com sugestao e cancelamento =='
select set_config('test.uid',:A1,false);
select public.solicitar_consultoria(:P1, now()+interval '3 days', 'presencial', 'emagrecimento') as c2 \gset
select public.solicitar_consultoria(:P1, now()+interval '4 days', 'online', 'emagrecimento') as c3 \gset
select set_config('test.uid',:P1,false);
select public.recusar_consultoria(:'c2','');
select public.recusar_consultoria(:'c2','Nesse dia nao consigo, pode ser quinta 18h?', now()+interval '5 days');
select public.confirmar_consultoria(:'c2','https://x.com',null);
select set_config('test.uid',:A1,false);
select status, resposta_personal, horario_sugerido is not null as tem_sugestao from consultorias where id=:'c2';
select public.cancelar_consultoria(:'c3','Imprevisto');
select status, cancelado_por = :A1 as cancelado_pelo_aluno, motivo_cancelamento from consultorias where id=:'c3';
select set_config('test.uid',:A2,false);
select public.cancelar_consultoria(:'c2');

\echo '== 5. aluno existente agenda com o personal dele (P2 sem perfil publico) e personal agenda direto =='
select set_config('test.uid',:A3,false);
select public.solicitar_consultoria(:P2, now()+interval '2 days', 'online', 'revisao do treino') is not null as a3_agendou_com_p2;
select set_config('test.uid',:P2,false);
select public.personal_agendar_consultoria('00000000-0000-0000-0000-0000000005a3', now()+interval '6 days', 'presencial', 'avaliacao', null, 'Academia Centro') as c5 \gset
select status, criado_por, local from consultorias where id=:'c5';
select public.personal_agendar_consultoria('00000000-0000-0000-0000-0000000005a3', now()+interval '6 days' + interval '10 minutes', 'presencial', 'sobreposta', null, 'Academia Centro');
select public.personal_agendar_consultoria('00000000-0000-0000-0000-0000000005b0', now()+interval '7 days', 'online', 'x sem conta', 'https://meet.google.com/a', null);
select set_config('test.uid',:P1,false);
select public.personal_agendar_consultoria('00000000-0000-0000-0000-0000000005a3', now()+interval '7 days', 'online', 'aluno de outro', 'https://meet.google.com/a', null);
select set_config('test.uid',:P3,false);
select count(*) as p3_ve from consultorias;
select set_config('test.uid',:A3,false);
select count(*) as a3_ve_so_as_dele from consultorias;
\echo '== 6. limite de pedidos em aberto =='
select set_config('test.uid',:A2,false);
select public.solicitar_consultoria(:P1, now()+interval '2 days'+ (g||' hours')::interval, 'online', 'limite') from generate_series(1,4) g;
