// E2E do cadastro do personal: /assinar -> link de confirmacao -> checkout MP automatico -> volta sem pagar -> Tentar de novo.
// Uso igual ao scripts/e2e-offline.mjs (build + vite preview na porta 4790 + playwright-core).
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:4790';
const UID = '22222222-2222-2222-2222-222222222222';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: 'novo@teste.invalid' })}.sig`;
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'novo@teste.invalid', email_confirmed_at: new Date().toISOString(), user_metadata: { role: 'personal', full_name: 'Personal Novo' }, app_metadata: {}, created_at: '2026-12-09T00:00:00Z' };
const profile = { id: UID, role: 'personal', full_name: 'Personal Novo', email: 'novo@teste.invalid', cref: '12345-G/SP', trainer_onboarding_completed: false };
let signupRedirect = null; let checkoutCalls = 0; let checkoutFails = false;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/mercadopago\.test/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Checkout Mercado Pago (simulado)</h1>' }));
await ctx.route(/supabase\.co/, async (route) => {
  const req = route.request(); const url = new URL(req.url()); const p = url.pathname;
  const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
  const ok = (b, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
  if (p.startsWith('/auth/v1/signup')) { signupRedirect = url.searchParams.get('redirect_to'); return ok({ ...user, email_confirmed_at: null, identities: [{}] }); }
  if (p.startsWith('/auth/v1/user')) return ok(user);
  if (p.startsWith('/auth/v1/token')) return ok({ access_token: jwt, token_type: 'bearer', expires_in: 3600, refresh_token: 'rt', user });
  if (p.startsWith('/rest/v1/profiles')) return ok(single ? profile : [profile]);
  if (p.startsWith('/rest/v1/profile_sensitive')) return ok(single ? { user_id: UID } : [{ user_id: UID }]);
  if (p.startsWith('/rest/v1/rpc/get_my_subscription_status')) return ok([{ is_exempt: false, has_access: false, status: 'sem_assinatura', plan_code: 'personal_ilimitado', monthly_amount_cents: 3990 }]);
  if (p.startsWith('/functions/v1/create-mp-subscription')) { checkoutCalls++; return checkoutFails ? ok({ error: 'x' }, 500) : ok({ url: 'https://www.mercadopago.test/checkout?preapproval_id=pre_1' }); }
  if (p.startsWith('/rest/v1/rpc/')) return ok(null);
  return ok(single ? null : []);
});
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const step = async (n, fn) => { try { await fn(); console.log('OK  ', n); } catch (e) { console.log('FAIL', n, '-', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/claude-1000/pw-shots/act-${n.replace(/\W+/g, '_')}.png` }); } };

await step('cadastro em /assinar manda o link para /app/personal/ativar', async () => {
  await page.goto(`${BASE}/assinar`);
  await page.getByLabel('Nome completo').fill('Personal Novo');
  await page.getByLabel('CREF', { exact: true }).fill('012345-G/SP');
  await page.getByLabel('WhatsApp').fill('11999990000');
  await page.getByLabel('E-mail profissional').fill('novo@teste.invalid');
  await page.getByLabel('CPF', { exact: true }).fill('52998224725');
  await page.getByLabel(/Autorizo o FOC Forma/).check();
  await page.getByLabel(/Crie sua senha/).fill('senha12345');
  await page.getByRole('button', { name: /dias grátis/ }).click();
  await page.getByText(/ao confirmar, você vai direto ao pagamento/).waitFor();
  if (!signupRedirect?.endsWith('/app/personal/ativar')) throw new Error('redirect_to=' + signupRedirect);
});
await step('link de confirmação abre o checkout do Mercado Pago sozinho', async () => {
  await page.goto(`${BASE}/app/personal/ativar#access_token=${jwt}&refresh_token=rt&expires_in=3600&expires_at=${Math.floor(Date.now() / 1000) + 3600}&token_type=bearer&type=signup`);
  await page.waitForURL(/mercadopago\.test\/checkout/, { timeout: 15000 });
  if (checkoutCalls !== 1) throw new Error('checkout calls ' + checkoutCalls);
});
await step('voltou do MP sem pagar: Minha Assinatura com Tentar de novo', async () => {
  await page.goto(`${BASE}/app/personal/assinatura?retorno=mp`);
  await page.getByText(/O pagamento não foi concluído no Mercado Pago/).waitFor({ timeout: 12000 });
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await page.waitForURL(/mercadopago\.test\/checkout/, { timeout: 15000 });
});
await step('falha ao criar a assinatura: volta para Minha Assinatura, conta mantida', async () => {
  checkoutFails = true;
  await page.goto(`${BASE}/app/personal/ativar`);
  await page.getByText(/Não foi possível abrir o pagamento agora/).waitFor({ timeout: 15000 });
  if (!/\/app\/personal\/assinatura/.test(page.url())) throw new Error(page.url());
  await page.getByRole('heading', { name: 'Minha Assinatura' }).waitFor();
});
await page.screenshot({ path: '/tmp/claude-1000/pw-shots/act-final.png' });
console.log('PAGE_ERRORS', errors);
await browser.close();
