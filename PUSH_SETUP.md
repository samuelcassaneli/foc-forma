# Notificações Web Push — Setup

Funcionam com o app fechado (Android, desktop; iOS 16.4+ somente com o PWA instalado na Tela de Início).

## 1. Gerar as chaves VAPID (uma vez)
```
npx web-push generate-vapid-keys
```
Guarde a chave **privada** apenas como secret (nunca em arquivo/commit/chat).

## 2. Secrets das Edge Functions
```
supabase secrets set VAPID_PUBLIC_KEY=<publica> VAPID_PRIVATE_KEY=<privada> VAPID_SUBJECT=mailto:contato@focsmart.com.br
```
`CRON_SECRET` já existe (usado por `billing-reminders`) e também protege o modo diário.

## 3. Frontend
No `.env.local` e nos secrets do build (Cloudflare Pages / GitHub Actions): `VITE_VAPID_PUBLIC_KEY=<publica>`.
Sem essa variável a tela mostra "Notificações indisponíveis".

## 4. Banco e deploy
1. Aplicar `supabase/migrations/010_push_notifications.sql` no SQL Editor.
2. `supabase functions deploy send-push-notification` e `supabase functions deploy billing-reminders`.
   `send-push-notification` usa `verify_jwt = false` (config.toml): a função valida o JWT do usuário
   ou o header `x-cron-secret` antes de agir.

## 5. Cron diário (lembrete de treino, mensalidades, solicitações pendentes)
Agendar via pg_cron (12:00 UTC = 09:00 em Brasília), no SQL Editor:
```sql
select cron.schedule('push-daily', '0 12 * * *', $$
  select net.http_post(
    url := 'https://sfeqenjhqnktidqnacvg.supabase.co/functions/v1/send-push-notification',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{"event":"daily"}'::jsonb
  );
$$);
```

## Eventos
- `treino_finalizado` (aluno autenticado): ao concluir todos os exercícios do dia; o destinatário (personal) é derivado no servidor.
- `daily` (cron): `lembrete_treino`, `pagamento` (aluno e personal) e `convite`.
- `billing-reminders`: envia push junto dos e-mails de cartão/renovação/bloqueio.
- Anti-duplicidade em `push_notification_log` (unique user_id + dedupe_key). Assinaturas com 404/410 são removidas.
