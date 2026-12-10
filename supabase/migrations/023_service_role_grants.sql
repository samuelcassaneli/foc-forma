-- ============================================================================
-- FOC Forma — Migração 023: GRANTs para service_role no schema public
-- ============================================================================
-- A12 (auditoria): create-mp-subscription devolvia 500 "permission denied for table profiles".
-- As Edge Functions usam a service_role, que ignora o RLS mas ainda precisa de GRANT na tabela;
-- a 001 (e as seguintes) só deram GRANT para anon e authenticated. Em produção NENHUMA tabela
-- do public tinha GRANT para service_role (afetava checkout, webhook, billing-reminders, push,
-- admin-set-courtesy e send-invite-email).
--
-- Também define privilégios padrão: tabelas, sequences e functions criadas depois pelo dono das
-- migrações (postgres) já nascem com GRANT para service_role. Idempotente.
-- ============================================================================

grant usage on schema public to service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;
