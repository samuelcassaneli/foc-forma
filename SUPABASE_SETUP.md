# Configuração do Supabase — FOC Forma

Este guia marca **exatamente** onde entram a URL e a chave anônima (`anon key`) quando o Samuel criar o projeto no Supabase.

## 1. Projeto Supabase criado e onde colocar a chave anônima

- **Referência do projeto:** `sfeqenjhqnktidqnacvg`
- **URL configurada em `.env.local`:** `https://sfeqenjhqnktidqnacvg.supabase.co`
- **Painel SQL Editor:** `https://supabase.com/dashboard/project/sfeqenjhqnktidqnacvg/sql/new`
- **Painel API Keys:** `https://supabase.com/dashboard/project/sfeqenjhqnktidqnacvg/settings/api`

O arquivo `.env.local` (ignorado pelo Git) já foi criado com `VITE_SUPABASE_URL` preenchida. Falta apenas o Samuel colar a **anon key (public)**:

```env
VITE_SUPABASE_URL=https://sfeqenjhqnktidqnacvg.supabase.co
VITE_SUPABASE_ANON_KEY=cole-aqui-a-chave-anon-publica
```

- **Código que lê essas chaves:** [`src/lib/supabase.ts`](./src/lib/supabase.ts)
- Enquanto `VITE_SUPABASE_ANON_KEY` estiver vazia, o app roda automaticamente no **Modo Demo Local** (dados fictícios claramente marcados como `DEMO`, salvos no navegador).
- Assim que a chave `anon` for preenchida e o servidor reiniciado (`npm run dev` ou novo build), o app ativa automaticamente o **Modo Supabase** (Auth + Postgres + RLS + Storage).

> **REGRA DE SEGURANÇA:** Use **SOMENTE** a chave `anon` (pública) no frontend. A `service_role` key **NUNCA** deve ser colocada em `.env.local`, em código frontend ou em commits Git. O arquivo `.env.local` já está listado no `.gitignore`.

## 2. Criar tabelas, RLS e Storage no Supabase

1. No painel do Supabase, abra **SQL Editor**.
2. Cole e execute o conteúdo completo de [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. O script cria:
   - Todas as tabelas (`profiles`, `students`, `exercises`, `workout_plans`, `workout_days`, `workout_exercises`, `workout_checkins`, `assessments`, `assessment_photos`, `lgpd_consents`).
   - Políticas **Row Level Security (RLS)** garantindo que o personal vê apenas seus alunos e o aluno vê apenas os próprios dados.
   - Buckets de Storage: `exercise-media` (GIFs/vídeos de exercícios) e `evolution-photos` (privado, com checagem de consentimento LGPD).

## 3. Vendoring de animações (ExerciseDB V1 OSS — aprovado em 09/dez/2026)

Os 14 GIFs do catálogo pt-BR já foram baixados em `public/exercises/*.gif` (1,3 MB no total) via `npm run vendor:gifs` e entram no precache offline do PWA (`dist/exercises/*.gif`), eliminando dependência da API externa do ExerciseDB em produção.

Para publicar esses mesmos 14 GIFs também no bucket `exercise-media` do Supabase Storage (a política RLS `exercise_media_trainer_upload` bloqueia corretamente uploads anônimos):
- Via conta de Personal confirmada:
  ```bash
  TEST_EMAIL=seu@email.com TEST_PASSWORD=suasenha npm run upload:gifs
  ```
- Ou via `service_role` pontual no terminal (NUNCA salvar no `.env.local` ou Git):
  ```bash
  SUPABASE_SERVICE_ROLE_KEY=sua-service-role npm run upload:gifs
  ```
- O personal também pode subir GIF/vídeo próprio diretamente na tela **Biblioteca de Exercícios**.

## 4. Mitigação de pausa do Supabase Free (7 dias sem uso)

O plano grátis do Supabase hiberna após 7 dias sem requisições. Para evitar pausa em produção:
- Configure um cron/monitor simples (ex.: GitHub Actions ou UptimeRobot) a cada 4 dias fazendo `GET https://sfeqenjhqnktidqnacvg.supabase.co/rest/v1/exercises?select=id&limit=1` com header `apikey: SUA_ANON_KEY`.
- Faça export periódico do banco até migrar para o plano Pro.
