# FOC Forma — Assinatura do Personal (Mercado Pago + Edge Functions)

Cobrança recorrente do personal (alunos ilimitados) via **assinatura sem plano associado
(preapproval)** do Mercado Pago, com trial de 7 dias, carência de 7 dias e lembretes por e-mail.

Pré-requisito: migração `supabase/migrations/007_trainer_subscriptions_paywall.sql` aplicada.

## 1. Credenciais do Mercado Pago

1. Acesse <https://www.mercadopago.com.br/developers/panel/app> e crie uma aplicação
   (produto: **Assinaturas**).
2. Em **Credenciais de produção** copie:
   - **Public Key** (`APP_USR-...`) — pública; vai em `VITE_MERCADOPAGO_PUBLIC_KEY` (`.env.local`).
   - **Access Token** (`APP_USR-...`) — SECRETO; vai somente em `MP_ACCESS_TOKEN` (Secrets da Edge Function).
3. Para testes use as **Credenciais de teste** e usuários de teste (comprador e vendedor). No checkout
   de teste, o `payer_email` precisa ser o e-mail do usuário comprador de teste.

## 2. Secrets das Edge Functions

Nunca coloque estes valores em `.env.local`, no código ou no Git.

```bash
supabase login
supabase link --project-ref sfeqenjhqnktidqnacvg

supabase secrets set \
  MP_ACCESS_TOKEN='APP_USR-...' \
  MP_WEBHOOK_SECRET='<assinatura secreta do webhook (passo 4)>' \
  MP_PLAN_AMOUNT='39.90' \
  RESEND_API_KEY='re_...' \
  BILLING_FROM_EMAIL='FOC Forma <nao-responda@focsmart.com.br>' \
  APP_PUBLIC_URL='https://focforma.focsmart.com.br' \
  CRON_SECRET="$(openssl rand -hex 32)"
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já são injetados
automaticamente pelo Supabase nas Edge Functions. Opcional: `APP_BASE_PATH` (padrão `/app`).

Guarde o valor do `CRON_SECRET` (ele será salvo também no Vault, passo 5).
O domínio de `BILLING_FROM_EMAIL` precisa estar verificado no Resend.

## 3. Deploy das funções

```bash
supabase functions deploy create-mp-subscription
supabase functions deploy send-invite-email
supabase functions deploy mercadopago-webhook --no-verify-jwt
supabase functions deploy billing-reminders --no-verify-jwt
```

(`supabase/config.toml` já define `verify_jwt = false` para as duas últimas.)

| Função | Chamada por | Contrato |
|---|---|---|
| `create-mp-subscription` | App (JWT do personal) | body `{action:'subscribe'}` → `{url}` / `{alreadyActive:true}`; `{action:'manage'}` → `{url}`; 503 `{error:'mercadopago_nao_configurado'}` |
| `mercadopago-webhook` | Mercado Pago | valida `x-signature`; 200 após processar, 401 assinatura inválida, 500 para o MP reenviar |
| `billing-reminders` | pg_cron (`Bearer CRON_SECRET`) | → `{ok, processed, summary}` |
| `send-invite-email` | App (JWT do personal) | body `{email, fullName, inviteUrl}` → `{sent:true}` / `{sent:false, reason}` |

## 4. Webhook no painel do Mercado Pago

Painel da aplicação → **Webhooks** → **Configurar notificações** (modo produção e teste):

- **URL:** `https://sfeqenjhqnktidqnacvg.supabase.co/functions/v1/mercadopago-webhook`
- **Eventos:**
  - **Planos e assinaturas** (`subscription_preapproval` e `subscription_authorized_payment`)
  - **Pagamentos** (`payment`)
- Salve e copie a **Assinatura secreta** gerada → `MP_WEBHOOK_SECRET`.
- Use **Simular notificação** para testar: um ID fictício retorna 200 com `ignored`.

## 5. Cron diário (pg_cron + pg_net + Vault)

No SQL Editor (habilite antes as extensões `pg_cron` e `pg_net` em Database → Extensions):

```sql
-- Guarda os segredos no Vault (rode uma vez; troque pelos valores reais)
select vault.create_secret('https://sfeqenjhqnktidqnacvg.supabase.co', 'project_url');
select vault.create_secret('<mesmo valor do CRON_SECRET>', 'billing_cron_secret');

-- Todo dia às 12:00 UTC (09:00 em Brasília)
select cron.schedule(
  'focforma-billing-reminders',
  '0 12 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/billing-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'billing_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Conferir execuções:  select * from cron.job_run_details order by start_time desc limit 10;
-- Remover:             select cron.unschedule('focforma-billing-reminders');
```

O que o cron faz: avisa cartão vencendo (15 e 7 dias), avisa renovação (15 e 7 dias),
marca `inadimplente` quando a carência de 7 dias termina (com e-mail) e volta para `pendente`
trials expirados sem pagamento. Sem `RESEND_API_KEY`, as mudanças de status acontecem e os
e-mails são apenas pulados.

## 6. Anti-robô: Turnstile no Supabase Auth

1. Cloudflare → **Turnstile** → adicionar site `focforma.focsmart.com.br` → copiar **Site Key** e **Secret Key**.
2. Supabase → **Authentication → Attack Protection** → ativar **Enable CAPTCHA protection**,
   provedor **Turnstile**, colar a **Secret Key**.
3. A **Site Key** (pública) vai em `VITE_TURNSTILE_SITE_KEY` no `.env.local` / secrets do build.
   A Secret Key fica somente no painel do Supabase.

## 7. Segurança e PCI

- O cartão é digitado **somente no checkout do Mercado Pago** (`init_point`). O FOC Forma nunca
  recebe, transmite ou guarda número completo do cartão nem CVV — fica fora do escopo PCI-DSS de
  armazenamento de dados de cartão.
- Guardamos apenas metadados seguros: bandeira, 4 últimos dígitos e mês/ano de validade
  (para avisar o vencimento).
- A troca de cartão é feita na área de assinaturas do Mercado Pago
  (<https://www.mercadopago.com.br/subscriptions>).
- `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `RESEND_API_KEY`, `CRON_SECRET` e `service_role`
  existem apenas como Secrets das Edge Functions; as funções nunca registram esses valores em log.
- O webhook rejeita (401) qualquer notificação sem assinatura `x-signature` válida.
