#!/usr/bin/env node
/**
 * Faz upload dos GIFs vendored em `public/exercises/*.gif` para o bucket
 * `exercise-media` do Supabase Storage.
 *
 * Modos de autenticação suportados (sem nunca gravar segredos em código):
 *   1. Via Personal Trainer autenticado (usa política RLS `exercise_media_trainer_upload`):
 *      TEST_EMAIL=personal@email.com TEST_PASSWORD=senha npm run upload:gifs
 *   2. Via Service Role em execução pontual no terminal (pasta compartilhada `catalog/`):
 *      SUPABASE_SERVICE_ROLE_KEY=... npm run upload:gifs
 *
 * Uso: npm run upload:gifs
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

async function run() {
  const env = loadEnvLocal();
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY ausente em .env.local.');
  }

  const exercisesDir = path.resolve(process.cwd(), 'public/exercises');
  if (!fs.existsSync(exercisesDir)) {
    throw new Error('Pasta public/exercises não encontrada. Execute `npm run vendor:gifs` antes.');
  }
  const files = fs.readdirSync(exercisesDir).filter((f) => f.endsWith('.gif')).sort();
  if (files.length === 0) {
    throw new Error('Nenhum arquivo .gif encontrado em public/exercises/.');
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const testEmail = process.env.TEST_EMAIL?.trim();
  const testPassword = process.env.TEST_PASSWORD?.trim();

  let bearerToken = anonKey;
  let folderPrefix = 'catalog';

  if (serviceRoleKey) {
    bearerToken = serviceRoleKey;
    folderPrefix = 'catalog';
    console.log('Modo upload: service_role (pasta catalog/ no bucket exercise-media)');
  } else if (testEmail && testPassword) {
    const loginRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok || !loginData.access_token || !loginData.user?.id) {
      throw new Error(`Falha ao autenticar: ${loginData.error_description || loginData.msg || loginRes.status}`);
    }
    bearerToken = loginData.access_token;
    folderPrefix = loginData.user.id;
    console.log(`Modo upload: usuário autenticado (pasta ${folderPrefix}/ no bucket exercise-media)`);
  } else {
    console.log('Testando permissão de upload anônimo no bucket exercise-media...');
  }

  let uploaded = 0;
  for (const file of files) {
    const fileBuf = fs.readFileSync(path.join(exercisesDir, file));
    const objectPath = `${folderPrefix}/${file}`;
    const res = await fetch(`${url}/storage/v1/object/exercise-media/${objectPath}`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey || anonKey,
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'image/gif',
        'x-upsert': 'true',
      },
      body: fileBuf,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Upload bloqueado em ${objectPath}: HTTP ${res.status} ${body}`);
    }
    uploaded += 1;
    const publicUrl = `${url}/storage/v1/object/public/exercise-media/${objectPath}`;
    console.log(`  [OK] ${file} -> ${publicUrl}`);
  }

  console.log(`\nUPLOAD_GIFS_OK: ${uploaded}/${files.length} GIFs publicados no bucket exercise-media.`);
}

run().catch((err) => {
  console.error('UPLOAD_GIFS_BLOCKED:', err.message);
  process.exit(1);
});
