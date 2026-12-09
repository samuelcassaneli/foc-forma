#!/usr/bin/env node
/**
 * Script de vendoring dos GIFs do ExerciseDB V1 OSS para hospedagem própria
 * (public/exercises/ ou posterior upload no bucket `exercise-media` do Supabase Storage).
 *
 * Uso: npm run vendor:gifs
 * Atribuição: ExerciseDB V1 OSS (https://oss.exercisedb.dev) — verificar decisão final de licença com Samuel.
 */
import fs from 'node:fs';
import path from 'node:path';

const EXERCISES_TO_VENDOR = [
  { id: '0CXGHya', slug: 'crucifixo-cabo' },
  { id: '0MlxeMn', slug: 'puxada-frontal' },
  { id: '0V2YQjW', slug: 'barra-fixa-neutra' },
  { id: '10Z2DXU', slug: 'leg-press-45' },
  { id: '17lJ1kr', slug: 'mesa-flexora' },
  { id: '0IgNjSM', slug: 'rosca-inversa-halter' },
  { id: '0jp9Rlz', slug: 'panturrilha-unilateral' },
  { id: '0dCyly0', slug: 'desenvolvimento-barra' },
  { id: '13VW2VO', slug: 'afundo-com-carga' },
];

const outDir = path.resolve(process.cwd(), 'public/exercises');
fs.mkdirSync(outDir, { recursive: true });

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log(`Baixando ${EXERCISES_TO_VENDOR.length} GIFs para ${outDir}...`);
  for (const item of EXERCISES_TO_VENDOR) {
    const url = `https://static.exercisedb.dev/media/${item.id}.gif`;
    const dest = path.join(outDir, `${item.id}.gif`);
    if (fs.existsSync(dest)) {
      console.log(`[skip] ${item.id}.gif já existe`);
      continue;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(dest, buf);
      console.log(`[ok] ${item.id}.gif (${Math.round(buf.length / 1024)} KB)`);
    } catch (err) {
      console.error(`[erro] ${item.id}: ${err.message}`);
    }
    await sleep(1200);
  }
  console.log('Concluído. Atribuição: ExerciseDB V1 OSS (https://oss.exercisedb.dev).');
}

run();
