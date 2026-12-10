// E2E offline real: Chromium + Service Worker do build, Supabase simulado na rede.
// Uso: npm run build && npx vite preview --port 4790 --strictPort & ; npm i --no-save playwright-core && node scripts/e2e-offline.mjs
// (executablePath aponta para /usr/bin/chromium; ajuste se necessário)
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:4790';
const UID = '11111111-1111-1111-1111-111111111111';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: 'aluno@teste.invalid' })}.sig`;
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'aluno@teste.invalid', user_metadata: { role: 'aluno', full_name: 'Aluno Offline' }, app_metadata: {}, created_at: '2026-12-01T00:00:00Z' };
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user };
const profile = { id: UID, role: 'aluno', full_name: 'Aluno Offline', email: 'aluno@teste.invalid' };
const student = { id: 'st-1', trainer_id: 'tr-1', user_id: UID, full_name: 'Aluno Offline', email: 'aluno@teste.invalid', status: 'ativo', invite_status: 'ativo', lgpd_health_consent: true, lgpd_photo_consent: false, onboarding_completed: true, plan_name: 'Presencial', goal: 'Hipertrofia', frequency_per_week: 3 };
const exercise = { id: 'ex-1', trainer_id: 'tr-1', name_pt: 'Supino Reto', muscle_group: 'Peito', secondary_muscles: [], equipment: 'Barra', media_type: 'svg_fallback', steps_pt: ['Deite'], common_mistakes_pt: ['Arco'] };
const plan = { id: 'pl-1', trainer_id: 'tr-1', student_id: 'st-1', title: 'Ficha A', objective: 'Força', active: true, starts_at: '2026-12-01', workout_days: [{ id: 'd-1', code: 'A', name: 'Peito', weekday_hint: '', sort_order: 0, workout_exercises: [{ id: 'we-1', exercise_id: 'ex-1', sort_order: 0, sets: 3, reps: '12', load_kg: 20, rest_seconds: 60 }] }] };
const posted = [];
let netDown = false;

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/supabase\.co/, async (route) => {
  if (netDown) return route.abort('internetdisconnected');
  const req = route.request(); const url = new URL(req.url()); const p = url.pathname; const m = req.method();
  const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
  const ok = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  if (p.startsWith('/auth/v1/token')) return ok(session);
  if (p.startsWith('/auth/v1/user')) return ok(user);
  if (p.startsWith('/auth/v1/logout')) return ok({});
  if (p.startsWith('/rest/v1/profiles')) return ok(single ? profile : [profile]);
  if (p.startsWith('/rest/v1/students')) return ok(single ? student : [student]);
  if (p.startsWith('/rest/v1/exercises')) return ok([exercise]);
  if (p.startsWith('/rest/v1/workout_plans')) return ok([plan]);
  if (p.startsWith('/rest/v1/workout_checkins')) {
    if (m === 'POST' || m === 'PATCH') { const body = JSON.parse(req.postData() || '{}'); posted.push(body); return ok({ id: 'srv-' + posted.length, created_at: new Date().toISOString(), ...body }); }
    return ok(single ? null : posted.map((b, i) => ({ id: 'srv-' + (i + 1), created_at: 'x', ...b })));
  }
  if (p.startsWith('/rest/v1/rpc/')) return ok(null);
  if (p.startsWith('/functions/v1/')) return ok({});
  return ok(single ? null : []);
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const step = async (name, fn) => { try { await fn(); console.log('OK  ', name); } catch (e) { console.log('FAIL', name, '-', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/claude-1000/pw-shots/fail-${name.replace(/\W+/g, '_')}.png` }); } };

await step('login', async () => {
  await page.goto(`${BASE}/app/entrar`);
  await page.getByLabel('E-mail').fill('aluno@teste.invalid');
  await page.getByLabel('Senha', { exact: true }).fill('senha12345');
  await page.getByRole('button', { name: /Acessar plataforma/ }).click();
  await page.waitForURL(/\/app\/aluno/);
  await page.getByText('Supino Reto').first().waitFor({ timeout: 10000 });
});
await step('service worker ativo controlando a página', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await page.getByText('Supino Reto').first().waitFor();
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  if (!controlled) throw new Error('sem controller');
});
// Rede desligada de verdade (navegador offline + Supabase inacessível)
await ctx.setOffline(true); netDown = true;
await step('offline: recarregar abre o treino (sem tela branca, sem login)', async () => {
  await page.reload();
  await page.getByText('Supino Reto').first().waitFor({ timeout: 10000 });
  if (/\/entrar/.test(page.url())) throw new Error('foi para login: ' + page.url());
});
await page.screenshot({ path: '/tmp/claude-1000/pw-shots/offline-treino.png' });
await step('offline: abrir /app direto (app shell do SW)', async () => {
  await page.goto(`${BASE}/app`);
  await page.waitForURL(/\/app\/aluno/, { timeout: 10000 });
  await page.getByText('Supino Reto').first().waitFor();
});
await step('offline: check-in entra na fila', async () => {
  await page.getByRole('button', { name: 'Concluir Supino Reto' }).click();
  await page.getByRole('button', { name: 'Desmarcar conclusão de Supino Reto' }).waitFor({ timeout: 5000 });
  const q = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith(':checkin-queue')).map((k) => JSON.parse(localStorage.getItem(k)).v.length));
  if (!q.length || q[0] < 1) throw new Error('fila vazia');
  if (posted.length) throw new Error('enviou sem rede');
});
await step('offline: recarregar mantém o check-in feito', async () => {
  await page.reload();
  await page.getByRole('button', { name: 'Desmarcar conclusão de Supino Reto' }).waitFor({ timeout: 10000 });
});
// Rede de volta
netDown = false; await ctx.setOffline(false);
await step('online: sincroniza a fila sem pedir login', async () => {
  for (let i = 0; i < 40 && posted.length === 0; i++) await page.waitForTimeout(250);
  if (posted.length === 0) throw new Error('nada enviado');
  if (/\/entrar/.test(page.url())) throw new Error('pediu login');
  const q = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith(':checkin-queue')).map((k) => JSON.parse(localStorage.getItem(k)).v.length));
  if (q[0] !== 0) throw new Error('fila não esvaziou: ' + q[0]);
});
await step('online: recarregar continua logado', async () => {
  await page.reload(); await page.getByText('Supino Reto').first().waitFor();
  if (/\/entrar/.test(page.url())) throw new Error('pediu login');
});
console.log('POSTED', posted.length, JSON.stringify(posted[0] ?? {}).slice(0, 120));
console.log('PAGE_ERRORS', errors);
await browser.close();
