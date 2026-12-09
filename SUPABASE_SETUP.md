# Configuração do Supabase — FOC Forma

Este guia marca **exatamente** onde entram a URL e a chave anônima (`anon key`) quando o Samuel criar o projeto no Supabase.

## 1. Onde colocar a URL e a chave anônima

1. Crie o arquivo `.env.local` na raiz do projeto (copiando [`.env.example`](./.env.example)):
   ```bash
   cp .env.example .env.local
   ```
2. Preencha as duas variáveis no `.env.local`:
   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica-aqui
   ```
3. **Código que lê essas chaves:** [`src/lib/supabase.ts`](./src/lib/supabase.ts)
   - Enquanto `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` estiverem vazias, o app roda automaticamente no **Modo Demo Local** (dados fictícios claramente marcados como `DEMO`, salvos no navegador).
   - Assim que as duas chaves forem preenchidas e o servidor reiniciado (`npm run dev` ou novo build), o app ativa automaticamente o **Modo Supabase** (Auth + Postgres + RLS + Storage).

> **REGRA DE SEGURANÇA:** Use **SOMENTE** a chave `anon` (pública) no frontend. A `service_role` key **NUNCA** deve ser colocada em `.env.local`, em código frontend ou em commits Git. O arquivo `.env.local` já está listado no `.gitignore`.

## 2. Criar tabelas, RLS e Storage no Supabase

1. No painel do Supabase, abra **SQL Editor**.
2. Cole e execute o conteúdo completo de [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. O script cria:
   - Todas as tabelas (`profiles`, `students`, `exercises`, `workout_plans`, `workout_days`, `workout_exercises`, `workout_checkins`, `assessments`, `assessment_photos`, `lgpd_consents`).
   - Políticas **Row Level Security (RLS)** garantindo que o personal vê apenas seus alunos e o aluno vê apenas os próprios dados.
   - Buckets de Storage: `exercise-media` (GIFs/vídeos de exercícios) e `evolution-photos` (privado, com checagem de consentimento LGPD).

## 3. Vendoring de animações (ExerciseDB V1 OSS)

Para não depender da API pública do ExerciseDB em produção (que possui rate limit):
- Execute `npm run vendor:gifs` para baixar localmente em `public/exercises/` os GIFs dos exercícios do catálogo padrão (mantendo atribuição).
- Depois, opcionalmente faça upload desses arquivos para o bucket `exercise-media` no Supabase Storage, ou substitua pelos vídeos/GIFs gravados pelo próprio personal diretamente na tela **Biblioteca de Exercícios**.

## 4. Mitigação de pausa do Supabase Free (7 dias sem uso)

O plano grátis do Supabase hiberna após 7 dias sem requisições. Para evitar pausa em produção:
- Configure um cron/monitor simples (ex.: GitHub Actions ou UptimeRobot) a cada 4 dias fazendo `GET https://SEU-PROJETO.supabase.co/rest/v1/exercises?select=id&limit=1` com header `apikey: SUA_ANON_KEY`.
- Faça export periódico do banco até migrar para o plano Pro.
