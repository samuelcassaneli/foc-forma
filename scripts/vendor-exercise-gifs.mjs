#!/usr/bin/env node
/**
 * Script de vendoring dos GIFs do ExerciseDB V1 OSS para hospedagem própria
 * em `public/exercises/` (servidos localmente / precache PWA e prontos para
 * upload no bucket `exercise-media` do Supabase Storage via `npm run upload:gifs`).
 *
 * Uso: npm run vendor:gifs
 * Aprovado por Samuel em 09/dez/2026.
 * Atribuição mantida: ExerciseDB V1 OSS (https://oss.exercisedb.dev) — AGPL-3.0.
 */
import fs from 'node:fs';
import path from 'node:path';

export const EXERCISES_TO_VENDOR = [
  { id: '0CXGHya', slug: 'crucifixo-cabo' },
  { id: '13TpY4H', slug: 'flexao-solo' },
  { id: '3xK09Sk', slug: 'remada-costas' },
  { id: '0V2YQjW', slug: 'barra-fixa-neutra' },
  { id: '10Z2DXU', slug: 'leg-press-45' },
  { id: '13VW2VO', slug: 'afundo-com-carga' },
  { id: '17lJ1kr', slug: 'mesa-flexora' },
  { id: '0xDpB4L', slug: 'abducao-quadril' },
  { id: '0dCyly0', slug: 'desenvolvimento-barra' },
  { id: '0IgNjSM', slug: 'rosca-biceps-halter' },
  { id: '05Cf2v8', slug: 'mergulho-triceps' },
  { id: '03lzqwk', slug: 'elevacao-joelhos' },
  { id: '0jp9Rlz', slug: 'panturrilha-unilateral' },
  { id: '01qpYSe', slug: 'mobilidade-toracica' },
];

const outDir = path.resolve(process.cwd(), 'public/exercises');
fs.mkdirSync(outDir, { recursive: true });

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log(`Baixando ${EXERCISES_TO_VENDOR.length} GIFs para ${outDir}...`);
  let okCount = 0;
  let failCount = 0;

  for (const item of EXERCISES_TO_VENDOR) {
    const url = `https://static.exercisedb.dev/media/${item.id}.gif`;
    const dest = path.join(outDir, `${item.id}.gif`);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      console.log(`[skip] ${item.id}.gif já existe (${Math.round(fs.statSync(dest).size / 1024)} KB)`);
      okCount += 1;
      continue;
    }
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'FOC-Forma-Vendor/1.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500 || buf.subarray(0, 3).toString('ascii') !== 'GIF') {
        throw new Error(`Resposta inválida (${buf.length} bytes)`);
      }
      fs.writeFileSync(dest, buf);
      okCount += 1;
      console.log(`[ok] ${item.id}.gif (${item.slug}) — ${Math.round(buf.length / 1024)} KB`);
    } catch (err) {
      failCount += 1;
      console.error(`[erro] ${item.id} (${item.slug}): ${err.message}`);
    }
    await sleep(600);
  }

  console.log(
    `\nConcluído: ${okCount}/${EXERCISES_TO_VENDOR.length} GIFs baixados com sucesso (${failCount} falhas).`
  );
  console.log('Atribuição: ExerciseDB V1 OSS (https://oss.exercisedb.dev).');
  if (failCount > 0) process.exit(1);
}

run();
