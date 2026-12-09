#!/usr/bin/env node
/**
 * Verifica conectividade real com o Supabase configurado em .env.local
 * (NUNCA imprime a anon key nem segredos no terminal).
 *
 * Uso:
 *   npm run verify:supabase
 *
 * Opcional (para testar INSERT/SELECT/DELETE autenticado de ponta a ponta):
 *   TEST_EMAIL=seu@email.com TEST_PASSWORD=suasenha npm run verify:supabase
 */
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local não encontrado na raiz do projeto.');
  }
  const out = {};
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return out;
}

const TABLES = [
  'profiles',
  'students',
  'exercises',
  'workout_plans',
  'workout_days',
  'workout_exercises',
  'workout_checkins',
  'assessments',
  'assessment_photos',
  'lgpd_consents',
];

async function run() {
  const env = loadEnvLocal();
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error('VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY ausente em .env.local.');
  }

  console.log(`Conectando ao Supabase: ${url}`);
  const anonHeaders = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  };

  // 1. Leitura nas 10 tabelas (como anon — verifica existência, GRANTs e RLS ativo)
  for (const table of TABLES) {
    const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, {
      headers: anonHeaders,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Falha ao consultar public.${table}: HTTP ${res.status} ${body}`);
    }
    const rows = await res.json();
    console.log(`  [OK] SELECT public.${table} (HTTP 200, ${rows.length} registros visíveis para anon)`);
  }

  // 2. Validação de RLS na escrita anônima (DEVE ser bloqueada com Postgres 42501)
  const rlsRes = await fetch(`${url}/rest/v1/students`, {
    method: 'POST',
    headers: anonHeaders,
    body: JSON.stringify({
      trainer_id: '00000000-0000-0000-0000-000000000000',
      full_name: 'RLS Guard Probe',
      email: 'rls-probe@invalid.local',
      birth_date: '1990-01-01',
      sex: 'M',
      goal: 'Probe',
    }),
  });
  const rlsBody = await rlsRes.json().catch(() => ({}));
  if (rlsRes.ok || rlsBody.code !== '42501') {
    throw new Error(
      `RLS inesperado em students: esperado HTTP 401/403 + 42501, recebido HTTP ${rlsRes.status} (${rlsBody.code})`
    );
  }
  console.log('  [OK] RLS ativo: INSERT anônimo em public.students bloqueado (Postgres 42501)');

  // 3. Storage buckets
  for (const bucket of ['exercise-media', 'evolution-photos']) {
    const stRes = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: anonHeaders,
      body: JSON.stringify({ prefix: '', limit: 1 }),
    });
    if (!stRes.ok) {
      const body = await stRes.text();
      throw new Error(`Falha no bucket "${bucket}": HTTP ${stRes.status} ${body}`);
    }
    console.log(`  [OK] Storage bucket "${bucket}" acessível (HTTP ${stRes.status})`);
  }

  // 4. Auth settings
  const authRes = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: anonKey },
  });
  if (!authRes.ok) {
    throw new Error(`Auth settings falhou: HTTP ${authRes.status}`);
  }
  const authSettings = await authRes.json();
  console.log(
    `  [OK] Supabase Auth ativo (email=${Boolean(authSettings.external?.email)}, mailer_autoconfirm=${Boolean(authSettings.mailer_autoconfirm)})`
  );

  // 5. Teste opcional de escrita/leitura autenticada se credenciais confirmadas forem passadas via env
  const testEmail = process.env.TEST_EMAIL;
  const testPassword = process.env.TEST_PASSWORD;
  if (testEmail && testPassword) {
    console.log('Executando ciclo autenticado (login -> INSERT -> SELECT -> DELETE)...');
    const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token || !tokenData.user?.id) {
      throw new Error(`Falha no login autenticado: ${tokenData.error_description || tokenData.msg || tokenRes.status}`);
    }
    const uid = tokenData.user.id;
    const authHeaders = {
      apikey: anonKey,
      Authorization: `Bearer ${tokenData.access_token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    };

    // Garante perfil do usuário autenticado
    await fetch(`${url}/rest/v1/profiles`, {
      method: 'POST',
      headers: { ...authHeaders, Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        id: uid,
        role: 'personal',
        full_name: tokenData.user.user_metadata?.full_name || 'Personal Verificação',
        email: testEmail.toLowerCase(),
      }),
    });

    const insRes = await fetch(`${url}/rest/v1/students`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        trainer_id: uid,
        full_name: 'Smoke Test E2E (auto-removido)',
        email: `smoke-${Date.now()}@focforma.test`,
        birth_date: '1995-01-01',
        sex: 'F',
        goal: 'Verificação automática',
        is_demo: true,
      }),
    });
    const insRows = await insRes.json();
    if (!insRes.ok || !Array.isArray(insRows) || !insRows[0]?.id) {
      throw new Error(`Falha no INSERT autenticado em students: HTTP ${insRes.status} ${JSON.stringify(insRows)}`);
    }
    const createdId = insRows[0].id;
    console.log(`  [OK] INSERT autenticado em public.students (id=${createdId})`);

    const readRes = await fetch(`${url}/rest/v1/students?id=eq.${createdId}&select=id,full_name`, {
      headers: authHeaders,
    });
    const readRows = await readRes.json();
    if (!readRes.ok || !readRows[0]?.id) {
      throw new Error(`Falha no SELECT autenticado: HTTP ${readRes.status}`);
    }
    console.log(`  [OK] SELECT autenticado confirmou registro: ${readRows[0].full_name}`);

    const delRes = await fetch(`${url}/rest/v1/students?id=eq.${createdId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (!delRes.ok) {
      throw new Error(`Falha ao limpar registro de teste: HTTP ${delRes.status}`);
    }
    console.log('  [OK] DELETE limpeza concluída');
  } else if (!authSettings.mailer_autoconfirm) {
    console.log(
      '  [NOTA] mailer_autoconfirm=false: novos cadastros exigem confirmação por e-mail antes do primeiro INSERT autenticado. Para rodar o ciclo INSERT/SELECT/DELETE autenticado, passe TEST_EMAIL e TEST_PASSWORD de uma conta confirmada (ou desative "Confirm email" temporariamente em Auth > Providers > Email).'
    );
  }

  console.log('\nSUPABASE_LIVE_OK: Conexão, 10 tabelas, RLS, Storage e Auth validados com sucesso.');
}

run().catch((err) => {
  console.error('SUPABASE_LIVE_ERROR:', err.message);
  process.exit(1);
});
