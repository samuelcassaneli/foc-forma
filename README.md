# FOC Forma

App para personal trainer (FOC Smart): login do personal e dos alunos, treinos
com animacao de execucao, avaliacao fisica completa com relatorio em PDF e
acompanhamento de evolucao.

- PWA web (Vite + React + TypeScript), offline-first.
- Backend: Supabase Free (Postgres + Auth + Storage).
- Animacoes: GIFs do ExerciseDB V1 (vendored em public/exercises/).

## Deploy

Publicado via Cloudflare Pages a partir deste repo (branch main):
build `npm run build`, diretorio de saida `dist`.
URL publica: https://focforma.focsmart.com.br

## Desenvolvimento local

```bash
npm install
npm run dev
```

Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e
`VITE_SUPABASE_ANON_KEY`. Rode a migracao `supabase/migrations/001_initial_schema.sql`
no SQL Editor do projeto Supabase.
