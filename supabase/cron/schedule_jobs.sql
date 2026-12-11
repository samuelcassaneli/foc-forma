-- ============================================================================
-- FOC Forma — agendamentos pg_cron (rodar no SQL Editor; NÃO é migração automática)
-- ============================================================================
-- Requer as extensões pg_cron e pg_net (Database > Extensions) e o segredo CRON_SECRET salvo no
-- Vault do Supabase com o nome 'billing_cron_secret' (o MESMO valor do secret CRON_SECRET das Edge
-- Functions). Nenhum segredo fica neste arquivo.
-- Produção (10/dez/2026) já tem estes dois jobs com estes nomes; rodar de novo só os recria.
--   select vault.create_secret('<valor do CRON_SECRET>', 'billing_cron_secret');
-- ============================================================================

-- Cobrança: avisos de cartão/renovação, carência, teste vencido, cancelados e vencidos (09h BRT, 12h UTC)
select cron.unschedule('focforma-billing-reminders') where exists (
  select 1 from cron.job where jobname = 'focforma-billing-reminders'
);
select cron.schedule(
  'focforma-billing-reminders',
  '0 12 * * *',
  $$
  select net.http_post(
    url := 'https://sfeqenjhqnktidqnacvg.supabase.co/functions/v1/billing-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'billing_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Push diário: lembrete de treino, pagamentos e convites pendentes (09h BRT, 12h UTC)
select cron.unschedule('push-daily') where exists (
  select 1 from cron.job where jobname = 'push-daily'
);
select cron.schedule(
  'push-daily',
  '0 12 * * *',
  $$
  select net.http_post(
    url := 'https://sfeqenjhqnktidqnacvg.supabase.co/functions/v1/send-push-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'billing_cron_secret')
    ),
    body := '{"event":"daily"}'::jsonb
  );
  $$
);

-- Consultorias: lembrete 1 h antes para aluno e personal (push + e-mail), a cada 10 min
select cron.unschedule('focforma-consultoria-lembretes') where exists (
  select 1 from cron.job where jobname = 'focforma-consultoria-lembretes'
);
select cron.schedule(
  'focforma-consultoria-lembretes',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://sfeqenjhqnktidqnacvg.supabase.co/functions/v1/consultoria-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'billing_cron_secret')
    ),
    body := '{"event":"lembretes"}'::jsonb
  );
  $$
);
