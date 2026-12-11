# FOC Forma — CLAUDE.md (cérebro do projeto)

## Nome (A DEFINIR — o Samuel escolhe)
Opções propostas (09/dez/2026):
1. **FOC Treino** — direto, marca FOC, claro que é treino.
2. **FOC Forma** — "forma" = corpo em forma; curto e memorável.
3. **FOC Performance** — tom mais premium, foco em resultado.

Slug provisório do diretório: `foc-forma` (renomear quando o nome
for escolhido).

## Objetivo
App para personal trainer: o personal gerencia os alunos, monta treinos e
avaliações; o aluno entra com o próprio login, vê os treinos com animação de
como executar cada exercício corretamente, acompanha a própria evolução e
recebe a avaliação física com relatório.

## Modelo de Negócio e Direção de Produto (DECIDIDO — Samuel, 09/dez/2026)
- **Cobrança:** cobrar do **PERSONAL** (B2B), com **ALUNO ILIMITADO**.
- **Preço (DECIDIDO — Samuel, 09/dez/2026):** **R$ 39,90/mês** por personal, alunos ilimitados, **7 dias grátis**. Exibido na landing/paywall com a comparação "R$ 10 a menos" que a referência de R$ 49,90 (concorrente NUNCA nomeado). Fonte: `src/lib/billingConfig.ts`; cobrança real definida no servidor (`MP_PLAN_AMOUNT`).
- **Pagamento: Mercado Pago** (assinatura recorrente / preapproval), não Stripe. Access Token só como secret de Edge Function.
- **UX/UI:** padrão **FOC Smart** (`#f7f8f7` / `#16181C` / `#35C8D8`, Inter + Space Grotesk, zero emojis, zero neon) com **animação fluida**.
- **Arquitetura de URLs (ATIVA desde 09/dez/2026):** raiz `focforma.focsmart.com.br/` = landing de venda (`/` e `/assinar`); app PWA em `/app/*` (`/app/entrar`, `/app/cadastro`, `/app/convite/:token`, `/app/personais`, `/app/p/:slug`, `/app/personal/*`, `/app/aluno/*`, `/app/admin`). Manifest `id/scope/start_url = /app`; assets em `/` (`base: '/'`). Links antigos (`/entrar`, `/personal/*`, `/convite/:token`, `/p/:slug`...) redirecionam para `/app/...`; PWA já instalado com start_url antigo `/` é redirecionado da landing para `/app` (detecção `display-mode: standalone`). Helper: `src/lib/appBase.ts` (`appPath`, `appAbsoluteUrl`).
- **Entrada de usuários:** personal SEM cadastro livre — só pela landing (`/assinar`) + hard paywall; aluno entra por convite do personal OU conta grátis com CPF (`/app/cadastro`).
- **Ainda na fila (fase posterior):** fluxo de migração fácil para personais vindos de outro app (sem nomear concorrente).

## Status Atual do Produto (09/dez/2026)
- **PWA em produção:** `https://focforma.focsmart.com.br` (Cloudflare Pages, 100% instalável no Chrome/Brave/Android/iOS, ícones PNG 192/512/maskable, Service Worker Workbox ativo, offline-first).
- **Backend live:** Supabase `sfeqenjhqnktidqnacvg` (`https://sfeqenjhqnktidqnacvg.supabase.co`), sem modo demo na interface, login real para Personal e Aluno, 14 animações HD WebP 360×360 precacheadas.
- **Prioridade Alta (PersonalFit+): CONCLUÍDA** (commit `ec6b177` — check-in detalhado + Realtime, histórico de cargas com ajuste em 1 clique, gamificação com 8 medalhas e sequência, card compartilhável estilo Strava 1080×1920, gestão de pagamentos do personal + Pix do aluno).
- **Prioridade Média (PersonalFit+): CONCLUÍDA** (commit `aac1010` — modelos de treino reutilizáveis com aplicação em lote, biblioteca expandida com 44 exercícios pt-BR + vídeos próprios do personal, dashboard de negócio com KPIs de retenção/treinos/receita, comunidade privada da turma + grupos de desafios, treino em casa / lives, perfil público `/p/:slug`).
- **Correção de Fluxo — Convite Exclusivo, Descoberta e Onboarding Duplo + Instalação PWA: CONCLUÍDA** (commit `b9c44ea` — sem cadastro aberto de aluno no login; convite único `/convite/:token` com link/QR Code p/ WhatsApp; diretório público `/personais` + botão *Quero treinar com ele* + caixa *Solicitações*; dois onboardings completos — Personal e Aluno — encerrando com passo guiado de instalação do PWA via `beforeinstallprompt`, detecção `standalone` e aviso Chrome vs. Brave).
- **Painel do Dono/Admin (`/admin`): CONCLUÍDO** (role `admin` com bloqueio RBAC frontend + RLS estrito somente-admin + trigger anti-autopromoção no Postgres; zero conta/senha padrão; KPIs globais, Financeiro com gráfico mensal + preparação p/ receita B2B de assinaturas de personais, gestão/detalhe de usuários p/ suporte e tabela `activity_logs` com filtro por usuário/tipo).
- **Próximas etapas (na fila):** Prioridade Baixa (item 12: playlist/música durante o treino; item 13: cursos para personais se virar plataforma multi-personal) e migração fácil de personais vindos de outros apps (landing, assinatura e paywall já entregues).
- **Migrações SQL:** 002–007 aplicadas (006/007 pelo Samuel em 09/dez). **Pendente no SQL Editor:** `008_admin_actions.sql`, `009_trainer_identity_cpf_cref.sql`, `010_push_notifications.sql`, `011_courtesy_grants.sql` e `012_admin_view_as_read.sql` (nesta ordem; a 011 depende da 008).
- **Paywall + Mercado Pago, CPF do aluno, busca por perto e landing: CONCLUÍDOS no código** (rodada 09/dez noite — ver Decisões). Edge Functions no ar e webhook MP cadastrado; falta Turnstile, Resend e `CRON_SECRET` + cron (`MERCADOPAGO_SETUP.md`).

## Funcionalidades
1. **Login do personal** — cadastro e login do personal trainer; painel com
   todos os alunos, próximos treinos e avaliações a vencer.
2. **Login do aluno** — cada aluno entra com o próprio login e vê SÓ os
   próprios dados (treinos, avaliações, evolução).
3. **Treinos** — o personal monta a ficha (exercícios, séries, repetições,
   carga, descanso, observações); o aluno vê o treino do dia e dá check-in
   em cada exercício concluído.
4. **Animação de execução** — cada exercício mostra uma ANIMAÇÃO (GIF/vídeo)
   de como executar corretamente, com passos e erros comuns.
5. **Avaliação física completa** — anamnese, medidas (peso, altura,
   circunferências, dobras cutâneas), composição corporal (IMC, % de gordura
   por protocolo — ex.: Pollock 3/7 dobras, a definir), fotos de evolução.
6. **Relatório da avaliação** — relatório em PDF com os resultados, a
   comparação com a avaliação anterior e as recomendações do personal.
7. **Evolução** — gráficos de medidas e cargas ao longo do tempo; antes/depois
   com fotos; histórico de avaliações.
8. **Gestão de alunos** — cadastro, status (ativo/pausado), planos, contato.

## Plataforma: PWA web primeiro
- UM código para personal e alunos; funciona em qualquer celular sem loja de
  aplicativos (sem taxa Apple/Google, sem esperar aprovação).
- Instalável na tela inicial como app; cache offline para o aluno ver o treino
  na academia mesmo com sinal ruim.
- O Supabase serve a web e, no futuro, um app nativo — sem trocar o backend.

## Stack
- **Frontend:** PWA web (framework a decidir no build — React/Next ou
  similar; registrar a decisão aqui).
- **Backend/banco:** Supabase Free (Postgres + Auth + Storage + Realtime).
- **Animações:** ExerciseDB V1 OSS (principal) + free-exercise-db (reserva).
  Ver detalhes abaixo.

## Banco de dados: Supabase Free (DECIDIDO 09/dez/2026)
Limites do plano grátis verificados na página oficial do Supabase
(supabase.com — llms-full.txt e pricing) em 09/dez/2026:
- US$ 0/mês, sem cartão; 2 projetos ativos por organização.
- Banco Postgres: 500 MB; CPU compartilhada, 500 MB RAM.
- File storage: 1 GB; egress: 5 GB/mês (+ 5 GB cached).
- Auth: 50.000 usuários ativos/mês; Edge Functions: 500 mil chamadas/mês.
- Realtime: 200 conexões simultâneas.
- **Pausa após 1 semana sem atividade** (o projeto hiberna e precisa ser
  reativado no painel). Mitigação: monitor de keep-alive (ping periódico) e,
  quando o negócio pagar, upgrade para o Pro (US$ 25/mês, sem pausa, 8 GB
  de banco, 100 GB de storage).
- Sem backup automático no Free — exportar os dados periodicamente.

Por que não os outros (pesquisa 09/dez/2026):
- **Firebase Spark:** sem pausa e sem cartão, mas desde 03/fev/2026 o Cloud
  Storage NÃO existe no plano grátis (só no Blaze, pago) — as fotos de
  evolução do aluno ficariam sem lugar. Firestore: 1 GiB, 50 mil leituras
  e 20 mil escritas por dia. Descartado por falta de storage gratuito.
- **Turso Free:** 100 bancos, 5 GB, 500M linhas lidas/mês — generoso, mas é
  SÓ banco (sem auth, sem storage, sem hosting); arquiva após 10 dias sem
  uso; a Supabase anunciou a aquisição da Turso em 02/out/2026 (futuro
  incerto). Descartado como backend único.
- **Appwrite Cloud Free:** 2 projetos, 1 banco + 1 bucket + 2 funções por
  projeto, 75 mil MAU, 500 mil leituras e 250 mil escritas/mês, 2 GB de
  storage — bom, mas cotas de leitura/escrita menores que o Supabase e
  também pausa após 1 semana sem uso. Reserva.
- **Neon Free:** só Postgres (sem auth/storage/hosting). Descartado como
  backend único.

Por que o Supabase: é o único grátis com Auth + Postgres + Storage +
Realtime no mesmo lugar; o Row Level Security (RLS) resolve o controle de
acesso (personal vê os alunos dele; aluno só vê os próprios dados); e o
upgrade para o Pro é o caminho natural quando o app crescer.

## Animações de exercícios (DECIDIDO 09/dez/2026)
### Principal: ExerciseDB V1 OSS — `https://oss.exercisedb.dev/api/v1`
- Verificado NO AR em 09/dez/2026 (resposta real da API): 1.500 exercícios,
  GIF animado por exercício (`gifUrl`), músculos, equipamentos e instruções.
- Grátis, SEM chave de API, sem cadastro.
- Estratégia: NÃO depender da API em produção — baixar e guardar (vendoring)
  os GIFs dos exercícios usados no Supabase Storage no seed, para o app
  não quebrar se a API cair ou limitar. Manter atribuição.
- **ATENÇÃO — verificar com o Samuel:** a documentação diz que o endpoint
  V1 é "para exploração e desenvolvimento", com limite de requisições e
  possível instabilidade em produção; e houve uma notificação DMCA (nov/2025)
  disputando a propriedade do dataset ExerciseDB. A licença dos componentes
  open-source é AGPL-3.0. O vendoring com atribuição é a mitigação, mas a
  decisão final de uso é dele.
- V2 (RapidAPI) NÃO usar no grátis: plano Basic free = 2.000 chamadas/mês,
  só 200 exercícios e imagens com marca d'água.

### Reserva: free-exercise-db (yuhonas) — GitHub
- 876 exercícios, dados em domínio público (Unlicense), JSON + 2 fotos JPEG
  por exercício. SEM animação (só fotos) e a origem das imagens é
  desconhecida (o mantenedor diz que não sabe de onde vieram) — usar só
  como reserva de metadados (nomes, músculos, instruções).

### Descartados (com motivo)
- **free-exercise-db-api (vídeos Full-HD, MIT):** 317 exercícios com vídeos
  de homem/mulher — mas o PRÓPRIO AUTOR diz que não sabe a origem dos vídeos
  ("comprei de um vendedor e não sei de onde ele tirou — use with caution").
  Origem desconhecida = risco para produto comercial. Não usar como fonte
  principal.
- **MuscleWiki API:** 1.900+ exercícios com vídeos, mas o plano grátis
  (BASIC, 500 chamadas/mês) só funciona no Playground do site — a chave
  é recusada no próprio aplicativo; acesso direto custa US$ 10/mês
  (TESTING). Não é grátis para produção.

### Tradução pt-BR (obrigatório)
Todos os datasets são em INGLÊS. O app precisa de uma camada de tradução
pt-BR (nomes e instruções dos exercícios) guardada no próprio banco.

### Recurso extra (a implementar)
O personal pode subir o PRÓPRIO vídeo/GIF por exercício — isso elimina
qualquer risco de licença para o conteúdo dele.

## Skills (qualidade)
Usar as skills instaladas em `~/.agents/skills/` — principalmente
`impeccable` e `ui-ux-pro-max` para a qualidade visual, e o fluxo
planejar → executar → verificar (como o Codex/Claude Code fazem). Se uma
skill não existir nesse diretório, registrar aqui qual faltou.

## Dados
- Dados de demonstração CLARAMENTE marcados como demo. Nunca dado real de
  aluno, paciente ou personal.
- Seed inicial com 1 personal demo, 3 alunos demo, treinos e 1 avaliação
  de exemplo por aluno.

## Regras de trabalho
- Trabalhar de forma AUTÔNOMA: não parar para perguntas; decidir e registrar
  a decisão aqui.
- Registrar TODAS as decisões neste arquivo (seção Decisões abaixo).
- Git: iniciar repo, commitar por etapa.
- Ao final de cada módulo, testar o fluxo de ponta a ponta e registrar o
  resultado.
- Não usar emoji nem neon na interface. Paleta FOC Smart: #f7f8f7 / #16181C /
  #35C8D8. Fontes: Inter + Space Grotesk. pt-BR em toda a interface.
- Login com controle de acesso desde o início (RLS no Supabase: personal vê
  os alunos dele; aluno só vê os próprios dados).
- Dados de saúde são SENSÍVEIS (LGPD): consentimento do aluno, mínimo
  necessário, sem compartilhamento com terceiros, fotos de evolução só com
  autorização explícita.
- Segredos (chaves do Supabase) via Secure Vault, NUNCA em chat, arquivo ou
  código commitado.
- Sem preço no app público (regra FOC Smart: preço só em DM/checkout).

## Pendências ANTES do build
1. Samuel escolhe o NOME (FOC Treino / FOC Forma / FOC Performance).
2. ~~Samuel cria o projeto no Supabase (conta dele)~~ **CONCLUÍDO (09/dez/2026):** projeto `sfeqenjhqnktidqnacvg` (`https://sfeqenjhqnktidqnacvg.supabase.co`) criado, migração `001_initial_schema.sql` (10 tabelas + RLS + 2 buckets) e GRANTs aplicados, `.env.local` configurado com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, conexão live verificada.
3. ~~Samuel confirma o uso dos GIFs do ExerciseDB V1 (ver "ATENÇÃO" acima).~~ **APROVADO (09/dez/2026):** 14/14 GIFs baixados via `npm run vendor:gifs` em `public/exercises/*.gif` (1,3 MB total, precacheados no PWA e servidos sem depender da API externa; `0MlxeMn` retornou 404 na API e foi substituído por `3xK09Sk`). Upload para o bucket `exercise-media` via `npm run upload:gifs` pronto (requer sessão autenticada ou `service_role` temporária porque o RLS do Storage bloqueia corretamente upload anônimo com `403 AccessDenied`).

## Decisões
- **09/dez/2026 — Nome escolhido:** FOC Forma (Samuel). Build autônomo iniciado em 09/dez/2026.
- **09/dez/2026 — Projeto Supabase provisionado pelo Samuel:**
  - Ref: `sfeqenjhqnktidqnacvg` | URL: `https://sfeqenjhqnktidqnacvg.supabase.co`.
  - `.env.local` criado localmente (fora do Git via `.gitignore`) com `VITE_SUPABASE_URL` preenchida e `VITE_SUPABASE_ANON_KEY=` aguardando preenchimento pelo Samuel.
  - Documentado em `SUPABASE_SETUP.md` com links diretos para o SQL Editor e API Keys do projeto.
  - Camada `src/services/dataService.ts` com 100% dos métodos (auth, alunos, LGPD, exercícios, fichas de treino, check-ins, avaliações e fotos privadas com signed URL) prontos para Supabase assim que a `anon key` for inserida.
- **09/dez/2026 — Stack Frontend:** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + `vite-plugin-pwa` (Workbox) + React Router v7 + Recharts + jsPDF + Lucide React.
  - *Motivo:* PWA web offline-first (o aluno consulta treino, cadência e faz check-in na academia mesmo com sinal ruim), deploy estático gratuito sem servidor intermediário, falando direto com o Supabase Free via Auth + Postgres RLS + Storage.
- **09/dez/2026 — Arquitetura Dual-Mode (Supabase pronto + Modo Demo Local):**
  - Integração Supabase preparada em `src/lib/supabase.ts`, `.env.example`, `SUPABASE_SETUP.md` e `supabase/migrations/001_initial_schema.sql` (todas as tabelas, políticas RLS separando personal vs. aluno e buckets `exercise-media` e `evolution-photos`).
  - **Onde entram as chaves do Samuel:** arquivo `.env.local` (nunca commitado) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (somente chave `anon`, nunca `service_role`), lidas em `src/lib/supabase.ts`.
  - Enquanto as variáveis estiverem vazias, o app opera automaticamente no **Modo Demo Local** (`localStorage`, claramente identificado com badge `DEMO` e faixa de aviso), com isolamento de acesso espelhando o RLS do Postgres para validação completa de ponta a ponta.
- **09/dez/2026 — Animações de Exercícios e Mitigação de Rate-Limit/Offline:**
  - Durante o build, validamos em tempo real que `https://oss.exercisedb.dev/api/v1` aplica rate-limit HTTP 429 em rajadas.
  - Implementamos camada tripla: (1) catálogo pt-BR curado com 14 exercícios iniciais e IDs verificados do ExerciseDB V1 OSS + script `npm run vendor:gifs` (`scripts/vendor-exercise-gifs.mjs`) para vendoring; (2) guia biomecânico animado em SVG offline renderizado imediatamente até o GIF carregar ou quando offline; (3) upload de GIF/vídeo MP4/WebM próprio pelo personal trainer diretamente na Biblioteca de Exercícios.
- **09/dez/2026 — Protocolos de Avaliação Física & Relatório PDF:**
  - Implementados **Jackson & Pollock 3 dobras** (homens: peitoral, abdominal, coxa; mulheres: tricipital, supra-ilíaca, coxa) e **Jackson & Pollock 7 dobras**, com equação de Siri, IMC, massa magra/gorda e Relação Cintura-Quadril (RCQ), calculados em tempo real no formulário (`src/domain/assessment.ts`).
  - Relatório PDF gerado no cliente via `jsPDF` (`src/services/pdfReport.ts`) com comparação automática frente à avaliação anterior, perimetria, dobras, anamnese resumida, recomendações do personal e aviso LGPD.
- **09/dez/2026 — LGPD e Privacidade de Dados Sensíveis:**
  - Consentimento explícito obrigatório para dados de saúde (gate de primeiro acesso para alunos pendentes — demonstrado na conta `Marina Oliveira (DEMO)`).
  - Consentimento separado e revogável para fotos de evolução; o backend (RLS SQL + `dataService`) e a UI bloqueiam upload e exibição de fotos sem autorização explícita (demonstrado na conta `Lucas Ferreira (DEMO)`).
- **09/dez/2026 — Identidade Visual e Skills:**
  - Skills `impeccable` e `ui-ux-pro-max` encontradas e aplicadas (`PRODUCT.md` criado; `impeccable detect --json src` retornou `[]`, zero alertas).
  - Paleta FOC Smart aplicada sem emojis e sem neon (`#f7f8f7`, `#16181C`, `#35C8D8` + variante acessível `#0E7482` sobre fundos claros para contraste WCAG AA >= 4,5:1), fontes Inter + Space Grotesk, sem preços em telas públicas.

## Verificação e Testes por Módulo (09/dez/2026)
- **Módulo Domínio (Pollock 3/7, IMC, RCQ, comparativo):** `src/domain/assessment.test.ts` — 6/6 testes aprovados.
- **Módulo Dados / RBAC / LGPD:** `src/services/dataService.test.ts` — 4/4 testes aprovados (isolamento personal vs. aluno, bloqueio/liberação de fotos LGPD, check-ins e restrição de escrita).
- **Módulo Relatório PDF:** `src/services/pdfReport.test.ts` — 1/1 teste aprovado (PDF válido gerado com delta comparativo).
- **Módulo Fluxos Integrados (Auth, Painel Personal, Treino Aluno, Check-in, Gate LGPD):** `src/App.test.tsx` — 5/5 testes aprovados.
- **Typecheck + Build PWA:** `npm run lint` (`tsc --noEmit`) e `npm run build` (`tsc -b && vite build` com geração de `dist/manifest.webmanifest` e `dist/sw.js`) concluídos com zero erros.
- **Verificação E2E em Navegador Real (Chromium headless 1440px e 375px):** todos os fluxos validados sem erros de console, sem overflow horizontal, download real de relatório PDF validado, cache/manifesto PWA verificado e revisão visual das capturas concluída.
- **Verificação Live Supabase (`sfeqenjhqnktidqnacvg`, 09/dez/2026):**
  - App rebuildado em modo Supabase (`npm run build`), saindo do Modo Demo Local (banner demo e contas demo ocultados, campos limpos, chamadas reais para `https://sfeqenjhqnktidqnacvg.supabase.co/auth/v1/token`).
  - `npm run verify:supabase` (`scripts/verify-supabase-live.mjs`) confirmou: HTTP 200 nas 10 tabelas (`profiles`, `students`, `exercises`, `workout_plans`, `workout_days`, `workout_exercises`, `workout_checkins`, `assessments`, `assessment_photos`, `lgpd_consents`), RLS bloqueando escrita anônima com Postgres `42501`, buckets `exercise-media` e `evolution-photos` acessíveis e Supabase Auth ativo.
  - **Observação de Auth (`mailer_autoconfirm: false`):** o projeto exige confirmação de e-mail em novos cadastros antes de liberar sessão JWT autenticada (`auth.uid()`). Ajustamos `signUpPersonal`, `getSessionUser` (auto-upsert de `profiles` no 1º login confirmado) e `listExercises` (auto-seed do catálogo pt-BR com UUIDs reais no Postgres) para suportar esse fluxo nativamente. Para rodar o ciclo completo autenticado `INSERT -> SELECT -> DELETE`, basta executar `TEST_EMAIL=... TEST_PASSWORD=... npm run verify:supabase` com uma conta confirmada (ou desativar "Confirm email" temporariamente no painel Auth).
- **Vendoring de animações ExerciseDB V1 (09/dez/2026):**
  - `npm run vendor:gifs` baixou **14/14 GIFs válidos** em `public/exercises/*.gif` (1,3 MB total), incluídos no precache do PWA (`vite.config.ts`). Substituído `0MlxeMn` (HTTP 404 na origem) por `3xK09Sk` (`Remada / Puxada Horizontal (Costas)`, 68 KB).
  - `npm run upload:gifs` publicou **14/14 GIFs no bucket `exercise-media`** do Supabase Storage (pasta `5958f398-3852-4d40-8733-f71712f8350b/*.gif`, validado via CDN `HTTP/2 200 image/gif`).
  - Verificação em Chromium headless confirmou carregamento de todos os 14 GIFs a partir do app (`/exercises/*.gif`, HTTP 200, `180×180px`) sem chamadas externas a `static.exercisedb.dev`.
- **Verificação Live Autenticada dos 2 Perfis no Supabase (09/dez/2026):**
  - **Personal (`samuel@focsmart.com.br`):** login via UI em modo Supabase → auto-upsert em `public.profiles` (`id=5958f398-3852-4d40-8733-f71712f8350b`, `role=personal`, `full_name='Samuel Cassaneli'`) → redirecionado para `/personal` (`Supabase conectado`, sem banner demo) → auto-seed dos 14 exercícios pt-BR em `public.exercises` com UUIDs reais → tentativa de acesso a `/aluno` redirecionada para `/personal`.
  - **Aluno (`aluno@focforma.demo`):** login via UI em modo Supabase → auto-upsert em `public.profiles` (`id=5e082371-f9a3-46f6-926c-f6d6f5f7b264`, `role=aluno`, `full_name='Aluno Teste'`) → redirecionado para `/aluno` → tentativa de acesso a `/personal` bloqueada e redirecionada para `/aluno` → isolamento RLS confirmado em `public.profiles` (cada usuário vê apenas 1 linha: a própria).
  - **Escrita/Leitura/Remoção autenticada no Postgres (`npm run verify:supabase`):** `INSERT -> SELECT -> DELETE` em `public.students` autenticado como Personal concluído com sucesso e sem resíduos de teste.
- **09/dez/2026 — App Android (APK) via Capacitor 6 + GitHub Actions:**
  - Adicionado `@capacitor/core`, `@capacitor/cli` e `@capacitor/android` (`v6`, compatível com JDK 17 e Android SDK 34), configurado em `capacitor.config.ts` (`appId: br.com.focsmart.focforma`, `webDir: dist`, `androidScheme: https`) e projeto `android/` gerado e sincronizado com `dist/`.
  - **Build do APK no GitHub Actions (não local no servidor):** criado `.github/workflows/build-apk.yml` (dispara em `push` para `main` e `workflow_dispatch`), compilando o bundle web, executando `npx cap sync android` + `./gradlew assembleDebug --no-daemon` em `ubuntu-latest` com JDK 17 e publicando o artifact `foc-forma-debug-apk` (`foc-forma-debug.apk`).
  - **Secrets no GitHub Actions:** `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` configurados no repositório `samuelcassaneli/foc-forma` em 09/dez/2026 para o APK sair em modo Supabase real.
- **09/dez/2026 — Remoção total de modo demo e diagnóstico do PWA em branco:**
  - Removidos `src/data/demoSeed.ts`, `DEMO_USERS`, pré-preenchimento demo e banners/badges `DEMO` de toda a interface (`AuthPage`, `AppShell`, `dataService`). O catálogo pt-BR real dos 14 exercícios (com GIFs vendored) foi movido para `src/data/exercisesCatalog.ts`. O app opera exclusivamente com login e dados reais do Supabase.
- **09/dez/2026 — Instalabilidade PWA (Chrome/Brave/Android/iOS):**
  - Gerados ícones raster PNG a partir da marca FOC Forma: `public/icons/icon-192.png` (`192×192`, `purpose: any`), `public/icons/icon-512.png` (`512×512`, `purpose: any`), `public/icons/icon-512-maskable.png` (`512×512`, `purpose: maskable` com safe-zone) e `public/icons/apple-touch-icon.png` (`180×180` para iOS).
  - `vite.config.ts` atualizado com `manifest.id`, `scope`, `start_url`, ícones `image/png` separados (`any` e `maskable`), `navigateFallback: '/index.html'`, `clientsClaim: true`, `skipWaiting: true`.
  - Validado `dist/manifest.webmanifest`, `fetch` handler do Workbox em `dist/sw.js` e registro ativo do Service Worker em Chromium.
- **09/dez/2026 — Rodada de Melhorias PWA (Itens 1 a 5):**
  - **Item 1 (E-mail e primeiro acesso do aluno):** confirmado no Supabase Auth (`sfeqenjhqnktidqnacvg`) que `email: true` e `mailer_autoconfirm: false` (confirmação ativa). Adicionada aba **Ativar Aluno** em `AuthPage` (com suporte a link `?ativar=1&email=...`), `emailRedirectTo` apontando para o domínio real do PWA, botão **Enviar e-mail** (OTP/ativação) e **Copiar convite (WhatsApp)** em `StudentsPage`, além da migração `supabase/migrations/002_student_self_link.sql` (`link_student_self_by_email()`) para vincular automaticamente `students.user_id` quando o aluno confirmar o e-mail. Ressalva operacional documentada: o SMTP padrão do Supabase Free tem limite baixo (~2 e-mails/hora) e remetente genérico — recomenda-se configurar SMTP próprio (ex.: Resend/Brevo) + template pt-BR no painel Auth.
  - **Item 2 (Cadência + qualidade dos GIFs):** corrigido bug em `ExerciseMediaPlayer` onde "Ver cadência" substituía o GIF do exercício por um SVG genérico de barra/halter. Agora o botão **Ver cadência** mantém a animação do próprio exercício visível e acopla um guia visual de cadência em tempo real (fases e segundos). Todos os 14 GIFs (`180×180px`, maior resolução nativa do ExerciseDB V1 OSS) foram convertidos para **WebP animado `360×360px`** (`Lanczos + unsharp`, full-color, ~61–129 KB cada) servidos via `<picture>` com fallback para `.gif` e precache PWA.
  - **Item 3 (Nova avaliação sem aluno + UX de feedbacks):** criado `ToastProvider` global + `EmptyStudentState` orientativo em Avaliações, Treinos, Evolução e Painel do Personal com CTA direto para `/personal/alunos?novo=1` (que já abre o formulário de cadastro).
  - **Item 4 (Check-in ampliado na academia):** aluno ganhou cronômetro de sessão, check-in por série (`S1..SN`), edição de carga, seletor de esforço RPE (6–10), observação rápida e comparativo automático com o último treino (`+X kg`). Personal ganhou feed **Check-ins na academia e evolução diária** no Painel filtrável por aluno, exibindo treino do dia, exercícios, séries, volume e evolução em kg/%.
  - **Item 5 (Compartilhar treino estilo Strava):** criado `shareCardGenerator.ts` + `WorkoutSharePanel.tsx` gerando imagem PNG **1080×1920** (Stories/Status WhatsApp) com identidade FOC Forma (duração, exercícios, séries, volume, evolução do dia, toggle de privacidade do nome), com compartilhamento nativo (`navigator.share`) e download PNG.
- **09/dez/2026 — Leva PersonalFit+ — Prioridade Alta (Itens 1 a 5):**
  - **1) Registro detalhado + Tempo Real para o Personal:** `workout_checkins` estendido (`sets_completed`, `duration_seconds` + `supabase_realtime` em `supabase/migrations/003_priority_high_features.sql`, com fallback automático caso a migração 003 ainda não tenha sido aplicada); `TrainerDashboardPage` assina `subscribeCheckinsRealtime` e exibe badge `Tempo real` + duração e detalhamento da sessão do aluno.
  - **2) Histórico de carga por exercício (Aluno e Personal):** `getExerciseLoadHistory()` em `src/domain/checkinStats.ts`; no aluno pré-preenche a última carga real e exibe mini-histórico + Recorde Pessoal (PR); no `WorkoutsBuilderPage` do Personal exibe a última carga executada + botão de 1 clique *"Aplicar X kg na ficha"* para ajustar o próximo treino.
  - **3) Check-in rico e evolução acumulada por dia:** volume total em kg, séries, duração e destaques de evolução por dia visíveis ao personal e ao aluno.
  - **4) Gamificação (Medalhas e Sequência):** motor puro em `src/domain/gamification.ts` (8 medalhas em SVG FOC Smart + cálculo de sequência atual/melhor sequência/volume acumulado) exibido no `GamificationBadgesPanel` na tela de Evolução e resumo de sequência no treino do aluno.
  - **5) Gestão de Pagamentos (Personal + Aluno dentro do app):** tabela `public.student_payments` com RLS estrito em `003_priority_high_features.sql` (nunca exposta em telas públicas); nova tela `src/pages/PaymentsPage.tsx` em `/personal/pagamentos` (recebido, a vencer, inadimplentes, lançamento de mensalidade com chave Pix / link de checkout e confirmação de pagamento) e `/aluno/pagamentos` (Pix Copia e Cola, link de pagamento e botão "Já paguei").
- **09/dez/2026 — Leva PersonalFit+ — Prioridade Média (Itens 6 a 11):**
  - **Migração SQL:** `supabase/migrations/004_priority_medium_features.sql` (`workout_templates`, `community_posts`, `community_challenges`, `challenge_participants`, `home_sessions`, função `current_trainer_scope()`, colunas públicas em `profiles` e RPC pública `get_public_trainer_profile(p_slug)` sem expor e-mail ou preços). Todas as telas tratam graciosamente a ausência temporária da migração sem erros de runtime.
  - **6) Feed social e grupos de desafios entre alunos:** `src/pages/CommunityPage.tsx` (`/personal/comunidade` e `/aluno/comunidade`), isolado por turma do personal via RLS, com desafios (meta por treinos ou volume kg), adesão em 1 clique, publicações e aplausos.
  - **7) Modelos de treino reutilizáveis:** seção *Modelos de Treino Reutilizáveis* em `src/pages/trainer/WorkoutsBuilderPage.tsx` — salvar ficha atual como modelo, carregar no aluno ativo ou **prescrever em lote para vários alunos** em minutos.
  - **8) Biblioteca ampliada de exercícios + vídeos próprios:** `src/data/exercisesCatalog.ts` expandido de 14 para **44 exercícios em pt-BR** (peito, costas, pernas, glúteos, ombros, bíceps, tríceps, abdômen e funcional/em casa) + botão **Importar catálogo (44)** em `ExercisesLibraryPage.tsx` (`syncBaseExercisesCatalog`) somado ao upload de vídeos próprios MP4/WebM/GIF por exercício.
  - **9) Treino em casa e lives:** `src/pages/HomeWorkoutsPage.tsx` (`/personal/em-casa` e `/aluno/em-casa`) com aulas gravadas (embed automático do YouTube), agendamento de lives (Google Meet / Zoom / YouTube Live) e filtros por tipo.
  - **10) Dashboard de negócio do personal:** `src/pages/trainer/TrainerDashboardPage.tsx` ampliado com 5 KPIs de gestão (Alunos ativos + taxa de retenção %, Treinos concluídos no mês, Receita recebida no mês + inadimplentes, Avaliações a vencer e Check-ins totais).
  - **11) Perfil público do personal para captação:** `src/pages/trainer/PublicProfileSettingsPage.tsx` (`/personal/perfil-publico`) para o personal configurar slug, CREF, cidade, especialidades, bio, Instagram e WhatsApp + página pública `src/pages/PublicTrainerProfilePage.tsx` (`/p/:slug`) no padrão FOC Smart, **sem preços públicos** e com CTA direto para WhatsApp.
  - **Navegação mobile aprimorada:** `src/components/AppShell.tsx` mantém a barra inferior com 5 itens principais e adiciona menu superior completo (touch target >= 44px) para alcançar todas as seções em telas pequenas.
  - **Verificação:** `npm run lint` (0 erros), `npm test` (6 arquivos, 21/21 testes aprovados), `npm run build` (PWA + Workbox precache 34 entradas), `impeccable detect --json src` (`[]`, 0 alertas), zero menções a concorrentes em `src/`, e auditoria E2E em Chromium headless (390px e 1440px) em todas as rotas de personal, aluno e perfil público com `PAGE_ERRORS: []` e `OVERFLOWS: []`.
- **09/dez/2026 — Correção de Fluxo (Convite Exclusivo, Diretório de Descoberta e Onboarding Duplo Personal/Aluno + Instalação PWA):**
  - **Migração SQL:** `supabase/migrations/005_invites_discovery_onboarding.sql` (colunas `invite_token`, `invite_status`, `invited_at`, `onboarding_completed`, `onboarding_data` em `students`; `discoverable_in_directory`, `service_mode`, `monthly_price_cents`, `avatar_url`, `pix_key`, `plans_summary`, `service_location`, `trainer_onboarding_completed` em `profiles`; tabelas `training_requests` e `trainer_reviews`; RPCs seguras `get_student_invite`, `accept_student_invite`, `submit_training_request`, `list_public_trainers`, `list_public_trainer_reviews` e `get_my_trainer_summary`).
  - **1) Fluxo de Convite (sem aluno órfão):** removida a aba aberta `Ativar Aluno` de `AuthPage.tsx` (agora apenas `Entrar`, `Sou Personal Trainer` e link para `/personais`). Personal convida em `/personal/alunos`, gerando link único `/convite/:token` + QR Code offline (`InviteQrPanel.tsx` com `qrcode`) para compartilhar no WhatsApp ou por e-mail; na rota `/convite/:token` (`StudentInvitePage.tsx`), o aluno vê quem o convidou, tem o e-mail travado, cria a senha e entra no onboarding. Proteção contra aluno sem personal em `StudentWorkoutPage.tsx` (orienta a escolher outro profissional em `/personais`) e aviso ao desvincular aluno.
  - **2) Descoberta ("Encontre seu personal") e Caixa Solicitações:** diretório público `/personais` (`FindTrainerDirectoryPage.tsx`) com filtros por especialidade, cidade/modalidade (presencial/online/híbrido) e faixa de preço mensal (valor do acompanhamento do personal ou "Sob consulta" — nunca preço do SaaS FOC Forma); perfil público `/p/:slug` (`PublicTrainerProfilePage.tsx`) com bio, CREF, foto, planos, avaliações de alunos e botão **Quero treinar com ele**; caixa **Solicitações** + aba **Convites pendentes** em `/personal/alunos` (`StudentsPage.tsx`) e alertas no `TrainerDashboardPage.tsx`, onde aprovar uma solicitação gera o convite + QR Code automaticamente. Opção explícita de aparecer ou não na busca pública em `PublicProfileSettingsPage.tsx`.
  - **3) Dois Onboardings Completos + Passo de Instalar PWA:**
    - **Personal (`TrainerOnboardingWizard.tsx`):** 4 etapas — boas-vindas + perfil (nome, foto, CREF, WhatsApp, bio), especialidades/planos/chave Pix, local/modalidade + opção de aparecer no diretório `/personais`, e passo final de instalar o PWA.
    - **Aluno (`StudentOnboardingWizard.tsx`):** 4 etapas — boas-vindas + card de quem o convidou + dados/objetivo, experiência e disponibilidade (dias/horário/local), saúde/lesões (PAR-Q) + consentimento LGPD, e passo final de instalar o PWA. Ao concluir, o personal vê o **Resumo do Onboarding** no Painel e na ficha de Alunos com CTAs diretos para prescrever o 1º treino e a 1ª avaliação.
    - **Passo de Instalar o PWA (`PwaInstallStep.tsx` + `usePwaInstall.ts`):** captura global de `beforeinstallprompt` (iniciada em `main.tsx`) para botão nativo **Instalar app**; detecção automática de `display-mode: standalone` (pula o passo quando já instalado); instruções manuais por plataforma — Android Chrome (menu 3 pontos > Instalar app, com **aviso explícito de que no Brave vira atalho com miniatura, recomendando o Chrome**), iOS Safari (Compartilhar > Adicionar à Tela de Início) e Desktop — além dos botões **Já instalei** e **Pular por agora**.
  - **Verificação:** `npm run lint` (0 erros), `npm test` (6 arquivos, 24/24 testes aprovados), `npm run build` (PWA Workbox precache 34 entradas), `impeccable detect --json src` (`[]`), e E2E em Chromium headless (390px e 1440px) cobrindo `/entrar`, `/personais`, `/convite/:token`, onboarding do personal, `/personal/alunos` (3 abas), `/personal/perfil-publico` e proteção de aluno sem personal em `/aluno` com `PAGE_ERRORS: []` e `OVERFLOWS: []`.
- **09/dez/2026 — Painel do Dono/Admin (`/admin`) com Segurança RBAC/RLS e Logs de Suporte:**
  - **Migração SQL (`supabase/migrations/006_admin_panel_and_logs.sql`):**
    - Permite `role = 'admin'` em `public.profiles` além de `personal` e `aluno`.
    - **Nenhuma conta admin padrão ou senha fixa criada:** Samuel criará sua conta depois via card seguro e promoverá o e-mail desejado no SQL Editor (`service_role`).
    - Trigger `prevent_self_admin_escalation()` impede que qualquer usuário autenticado não-admin se autopromova para `role = 'admin'` via API/client.
    - Função `public.is_admin()` + políticas RLS de leitura global exclusivamente para `admin` em `profiles`, `students`, `student_payments`, `workout_plans`, `workout_checkins`, `assessments`, `training_requests` e `activity_logs`.
    - Tabela `public.trainer_subscriptions` criada como estrutura preparada para a receita B2B de assinaturas dos personais (paywall futuro da fase posterior — sem bloqueio hoje).
    - Tabela `public.activity_logs` com RLS **estritamente somente-admin para leitura** e RPC segura `log_activity_event(p_event_type, p_action, p_details)` que carimba automaticamente o usuário autenticado (sem permitir forjar identidade), instrumentada em login, convites, pagamentos, onboardings e erros inesperados no cliente (`src/main.tsx`).
  - **Dashboard `/admin` (`src/pages/admin/AdminDashboardPage.tsx` + `src/domain/adminStats.ts`):**
    - Protegido no frontend por `RoleRoute allowedRole="admin"` (bloqueia anônimos, personais e alunos).
    - **6 KPIs:** total de personais (ativos), total de alunos (ativos + convites pendentes), média de alunos/personal, MRR / receita no mês, inadimplência (%) e novos usuários no mês.
    - **Financeiro:** receita total acumulada, MRR B2B (preparado p/ paywall futuro), volume movimentado via `student_payments`, inadimplência em aberto, gráfico de receita por mês (6 meses, Recharts) e gráfico de novos usuários por mês.
    - **Usuários e Suporte:** contadores globais, lista pesquisável (nome, e-mail, papel, personal vinculado, status, data) com filtro por papel/convites pendentes e painel de **Detalhes para Suporte** (ID, vínculo, status LGPD/onboarding, cobranças e últimos eventos no log).
    - **Logs de Atividade:** lista em tempo real filtrável por tipo (`cadastro`, `login`, `convite`, `pagamento`, `onboarding`, `solicitacao`, `erro`) e busca por usuário/e-mail/ação.
  - **Verificação:** `npm run lint` (0 erros), `npm test` (7 arquivos / 28 testes aprovados, incluindo `adminStats.test.ts` e testes RBAC de bloqueio/liberação do `/admin`), `npm run build` (PWA OK), `impeccable detect --json src` (`[]`), e E2E em Chromium headless confirmando bloqueio de `/admin` para visitante, personal e aluno com `PAGE_ERRORS: []`.
- **09/dez/2026 — Decisão de URL (`/` landing + `/app` PWA) e mitigação de flash branco em deploy/cache:**
  - Registrada a arquitetura futura de URLs: raiz `focforma.focsmart.com.br/` para a landing page (fase posterior) e `focforma.focsmart.com.br/app` para o PWA (sem mover o app agora). Criado `src/lib/appBase.ts` (`APP_BASE_PATH` / `APP_ROUTER_BASENAME` / `appAbsoluteUrl`) e parametrizado `vite.config.ts` (`base`, `manifest.start_url`, `manifest.scope`, `navigateFallback`) via `VITE_APP_BASE_PATH` (default `'/'` hoje; `'/app'` quando a landing entrar).
  - Para eliminar o breve flash branco relatado durante atualizações de deploy/Service Worker: adicionado boot shell leve com a cor/marca FOC Forma em `index.html` (evita pintura branca antes do JS montar) e handler `vite:preloadError` em `src/main.tsx` com reload seguro (1x via `sessionStorage`) caso um chunk antigo expire no meio de um redeploy.

- Projeto Supabase criado 09/dez pelo Samuel: ref sfeqenjhqnktidqnacvg, URL https://sfeqenjhqnktidqnacvg.supabase.co. .env.local com VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (anon via Secure Vault; service_role nunca no frontend). Migracao 001_initial_schema.sql pronta p/ rodar no SQL Editor.

- **09/dez/2026 (noite) — Landing + Hard Paywall Mercado Pago + Aluno grátis com CPF + Busca por perto (migração 007):**
  - **Rodada iniciada pelo agy e concluída no Claude Code** (agy sem cota).
  - **Landing (`/`) e `/assinar`:** benefícios, como funciona, preço R$ 39,90/mês, 7 dias grátis e comparação com R$ 49,90 sem nomear concorrente. CTA "Testar 7 dias grátis". `/assinar` cria a conta do personal e manda para o checkout do Mercado Pago.
  - **Hard paywall:** `RoleRoute` (`src/App.tsx`) carrega `get_my_subscription_status()` para todo personal; rotas com `requireActiveSubscription` mostram `TrainerPaywallGate` sem assinatura/trial/carência vigente. Backend: políticas RESTRICTIVE de INSERT em `students`, `workout_plans`, `assessments`, `student_payments` exigem `has_active_trainer_subscription()`. Status resolvido no contexto `SubscriptionAccessContext` (sem consulta extra por tela).
  - **Bypass do dono:** `samuel@focsmart.com.br` e role `admin` nunca veem paywall (frontend `src/lib/ownerBypass.ts` + backend `is_owner_exempt()`). **Correção de segurança:** `is_owner_exempt()` passou a ler o e-mail CONFIRMADO de `auth.users` (antes lia `profiles.email`, que o próprio usuário podia editar pela política `profiles_update_own` e assim furar o paywall); trigger `sync_profile_email_from_auth` força `profiles.email` = e-mail do Auth; frontend usa o e-mail da sessão Auth.
  - **Mercado Pago (Edge Functions em `supabase/functions/`):** `create-mp-subscription` (preapproval R$ 39,90/mês com `free_trial` 7 dias só na 1ª vez, devolve `init_point`; `action:'manage'` devolve link de troca de cartão), `mercadopago-webhook` (valida `x-signature` HMAC; trata `subscription_preapproval`, `subscription_authorized_payment`, `payment`; grava `trainer_invoices` e metadados PCI-safe do cartão — bandeira, final, validade; falha = `em_carencia` com 7 dias de carência; MP refaz a cobrança), `billing-reminders` (cron diário: e-mail 15/7 dias antes do cartão vencer e da renovação, bloqueio após carência, trial expirado), `send-invite-email` (Resend). Nunca número de cartão/CVV no app. Setup completo em `MERCADOPAGO_SETUP.md`.
  - **Área "Minha Assinatura"** (`/app/personal/assinatura`, sempre acessível mesmo bloqueado): status, teste grátis, próxima cobrança, cartão (bandeira/final/validade), trocar cartão no MP, histórico de cobranças. Avisos in-app (`BillingAlertsBanner` + `src/domain/billingAlerts.ts`) em todas as telas do personal. `/admin` mostra cobranças das assinaturas.
  - **Aluno grátis com CPF (`/app/cadastro`) e no convite:** CPF obrigatório (Módulo 11 no front `src/domain/cpf.ts` e no banco `is_valid_cpf`), UNIQUE em `profile_sensitive` (RLS: só o próprio e admin), consentimento LGPD explícito (`CpfConsentFields`), Turnstile (`TurnstileWidget`, ativo quando `VITE_TURNSTILE_SITE_KEY` existir; validação real no Supabase Auth > Attack Protection), confirmação de e-mail obrigatória e limite por IP nativo do Supabase Auth.
  - **Busca por perto:** `/app/personais` com "Usar minha localização" (Geolocation API, posição só em memória), ordenação por distância, raio 5/10/25/50 km, "2,3 km de você · Bairro · Cidade". Personal informa bairro + localização aproximada (2 casas ≈ 1 km) no onboarding e no Perfil Público (`TrainerLocationField`, `src/lib/useGeolocation.ts`, `sortByDistance` em `src/domain/geo.ts`).
  - **Endurecimento pós-revisão de segurança (mesma noite):** (a) trigger `guard_student_profile_requires_cpf` impede criar/alterar perfil `aluno` pelo cliente sem CPF em `profile_sensitive` (fechava o atalho de cadastrar sem `role` nos metadados); (b) `check_cpf_available` revogada de `anon`/`authenticated` (evita enumeração de CPF) — o front não faz mais pré-checagem e o erro de CPF duplicado volta genérico; (c) `ativo` só libera com `current_period_end` vigente (prazo nulo só para `cortesia`); preapproval autorizada sem trial ganha janela provisória de 2 dias até o 1º pagamento aprovado; (d) cortesia do dono e `is_owner_exempt()` usam o e-mail confirmado de `auth.users`.
  - **Script `lint` corrigido:** era `tsc --noEmit` sobre `tsconfig.json` com `files: []` (não checava nada); agora `tsc -b`.
  - **Verificação:** `npm run lint` 0 erros, `npm test` 11 arquivos / 46 testes (novos: paywall bloqueia personal sem assinatura, bypass do dono, cadastro grátis com CPF inválido/válido, convite com CPF), `npm run build` OK (manifest `start_url`/`scope` `/app`). Edge Functions checadas com `tsc --strict` (Deno não instalado); NÃO testadas contra Mercado Pago/Resend reais.
  - **Pendências operacionais:** aplicar 006 e 007; `supabase secrets set` + `functions deploy`; cadastrar webhook no painel MP; criar Turnstile + ativar CAPTCHA no Supabase Auth; Resend com domínio verificado; agendar cron `billing-reminders`; conta admin do Samuel.

- **09/dez/2026 (noite) — Painel do Dono `/admin` completo (migração 008):**
  - **Mercado Pago configurado pelo Samuel:** aplicação "FOC Forma" (ID 5572562212888692), webhook cadastrado, secrets `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_PLAN_AMOUNT=39.90` e `APP_PUBLIC_URL` nas Edge Functions; Public Key de produção em `VITE_MERCADOPAGO_PUBLIC_KEY` (`.env.local`). **4 Edge Functions deployadas (09/dez, `supabase functions deploy --use-api`, v1 ACTIVE):** `create-mp-subscription` e `send-invite-email` (verify_jwt) e `mercadopago-webhook` e `billing-reminders` (`--no-verify-jwt`). Smoke test: OPTIONS 200; create-mp sem usuário 401 `nao_autenticado`; send-invite sem usuário 401; webhook com assinatura inválida 401 `assinatura_invalida`; billing-reminders 503 `cron_nao_configurado` (falta secret `CRON_SECRET` + agendamento pg_cron). Checkout real com cartão ainda não testado.
  - **Ações do admin só via RPC SECURITY DEFINER** que chamam `assert_admin()` (`auth.uid()` + `is_admin()`, senão 42501), sem EXECUTE para anon: `admin_update_user` (papel / status do aluno), `admin_update_student_record`, `admin_update_subscription` (status + fim do período; `ativo` exige data futura), `admin_delete_subscription`, `admin_delete_user` (apaga `auth.users` em cascata; nunca a si mesmo nem outro admin), `admin_delete_student_record`. Toda ação grava auditoria `sistema` em `activity_logs`.
  - **Logs confiáveis no servidor:** triggers `log_profile_signup` (cadastro) e `log_student_invite` (convite criado/aceito); pagamentos pelo webhook; login/onboarding/erro pelo cliente. `log_activity_event` endurecido: exige sessão, `sistema` só para admin, tamanho limitado.
  - **UI (`AdminDashboardPage` + `src/components/admin/`):** situação de pagamento por usuário (Pagando, Teste grátis, Cortesia/isento, Em carência, Inadimplente, Cancelada, Aguardando/Sem assinatura, Aluno grátis) com valor e próxima cobrança + filtro; rastreio com histórico completo do usuário (`listUserActivityLogs`, até 1000 eventos); ações com modal de confirmação (excluir usuário exige digitar o e-mail); aba Logs com usuário, ação, tipo, data/hora, filtro (inclui `sistema`) e busca, clique leva ao rastreio.
  - **Segurança em camadas:** rota `RoleRoute allowedRole="admin"` (personal/aluno redirecionados), métodos do `dataService` recusam não-admin antes de chamar o banco, RLS somente-admin na leitura (006), RPCs com `assert_admin()` na escrita (008), trigger anti-autopromoção (006).
  - **Verificação:** lint 0 erros, 50 testes (novos: personal e aluno bloqueados no `/admin` sem carregar dados; todas as ações/leituras de admin recusadas para personal e aluno; situação de pagamento), build OK. Ações NÃO testadas contra o Supabase real (aplicar a 008 antes).


- **09/dez/2026 (noite) — Identidade do personal: CPF obrigatório + formato do CREF (migração 009):**
  - Motivo: o Samuel criou conta de personal em `/assinar` com CREF falso e dados de teste; o cadastro aceitava qualquer coisa.
  - **CPF do personal** obrigatório em `/assinar` (`CpfConsentFields` + Turnstile) com dígitos verificadores (`isValidCpf` no front e `public.is_valid_cpf` no banco) e **1 CPF = 1 conta** (aluno ou personal) em `profile_sensitive` (RLS da 007: só o próprio e o admin). Triggers no Auth `guard_trainer_signup` (CPF_INVALIDO / CPF_CONSENTIMENTO / CREF_INVALIDO / CPF_DUPLICADO) e `provision_trainer_profile` (cria profile + CPF e remove o CPF dos metadados).
  - **Personal antigo sem CPF** é levado ao onboarding (sem "Pular") e registra pela RPC `register_my_cpf` (status em texto; limite de 5 falhas em 24 h contra enumeração; tabela `cpf_registration_attempts` sem acesso de cliente). O dono isento não precisa de CPF. Trigger `guard_trainer_profile_identity` exige CPF quando um perfil vira `personal` pelo cliente.
  - **CREF: só validação de FORMATO** (`src/domain/cref.ts` e `public.is_valid_cref_format`/`normalize_cref`): 1 a 6 dígitos (não todos zero), G/P e UF opcionais, gravado normalizado (`012345-G/SP`). NÃO comprova que o CREF existe — os CREFs não têm API pública; conferência real é manual no site do CREF da UF. Exigido no cadastro, no onboarding e no Perfil Público.
  - **Limite conhecido:** o paywall (`has_active_trainer_subscription`) não exige CPF, para não bloquear personais já pagantes; a exigência para contas antigas é no onboarding do painel.
  - **Verificação:** migração 009 executada 2x (idempotente) num Postgres 16 local (Docker) com stubs de `auth`: CPF inválido, CPF duplicado, sem consentimento, CREF vazio/absurdo recusados; cadastro válido cria profile + CPF e limpa o CPF dos metadados; RPC e limite de tentativas ok; cadastro de aluno intocado. Vitest 58/58, lint 0, build OK.

- **09/dez/2026 (noite) — E-mails no padrão FOC Smart:** `_shared/email.ts` (layout do convite e cobrança) com preheader, borda `#dce1de`, botão 44px e rodapé "FOC Forma · by FOC Smart". Templates do Supabase Auth em `supabase/email-templates/` (`confirm-signup.html`, `invite.html` + README com assuntos) para colar em Authentication > Email Templates; usam só `{{ .ConfirmationURL }}`. Renderizados em Chromium headless e conferidos. `send-invite-email` precisa de novo deploy para valer.

- **09/dez/2026 (noite) — Cortesia sem Mercado Pago (migração 011 + Edge Function `admin-set-courtesy`):**
  - Buraco achado pelo Samuel: para virar cortesia o personal tinha de passar pelo checkout do MP, e trocar para cortesia no `/admin` não cancelava o preapproval (o isento podia ser cobrado).
  - **Pré-concessão:** `/admin` > Usuários > "Cortesias pré-concedidas" (`CourtesyGrantsPanel`). Tabela `courtesy_grants` (RLS: só admin lê; escrita só pelas RPCs `admin_create_courtesy_grant` / `admin_revoke_courtesy_grant`, com auditoria). Quando o e-mail se cadastra e CONFIRMA, `apply_courtesy_grant_for` (triggers na confirmação do Auth e na criação do profile personal) cria a assinatura `cortesia`, plano `cortesia_admin`, 0 centavos; o checkout nunca aparece. Pré-conceder para e-mail que já tem conta é recusado (usar a troca abaixo).
  - **Troca de personal existente:** escolher Cortesia na assinatura do usuário chama `admin-set-courtesy` (só role admin): cancela o preapproval no MP (`PUT /preapproval/{id}` status cancelled), grava cortesia e registra no log; sem preapproval só troca o status; se o MP falhar, NADA muda (502). Trigger `guard_courtesy_requires_mp_cancel` impede virar cortesia pela RPC quando há preapproval vivo.
  - **Cortesia nunca vai ao MP:** `create-mp-subscription` devolve `alreadyActive` para cortesia inclusive em `manage`; "Minha Assinatura" esconde trocar cartão/assinar; sem avisos de cobrança; webhook já preservava cortesia.
  - **Verificação:** 011 executada 2x num Postgres 16 local com stubs: não-admin recusado, e-mail duplicado/existente/inválido recusado, cadastro sem confirmação não aplica, confirmação aplica (cortesia_admin, 0, log), trava de RPC com preapproval e passagem pela service role. Vitest 66/66 (cancelamento no MP com preapproval ativo, sem preapproval, 404/já cancelado, falha do MP; roteamento da cortesia para a Edge Function; personal cortesia sem paywall nem checkout). Build OK.
- **09/dez/2026 — Web Push (migração 010):** notificações push com o app fechado via Service Worker (`public/push-sw.js` importado pelo Workbox `importScripts`), VAPID (`VITE_VAPID_PUBLIC_KEY` no front; `VAPID_*` como secrets), tabelas `push_subscriptions` (RLS só do próprio usuário, sem leitura de admin), `notification_preferences` e `push_notification_log` (anti-duplicidade, só service_role). Edge Function `send-push-notification` (`verify_jwt=false` com validação interna de JWT ou `x-cron-secret`): evento `treino_finalizado` (destinatário derivado no servidor) e modo `daily` (lembrete de treino, mensalidades, solicitações); `billing-reminders` também envia push. UI: `NotificationSettingsCard` (Perfil Público do personal; Privacidade do aluno). Setup em `PUSH_SETUP.md`. Pendente: gerar chaves, secrets, aplicar 010, deploy, cron. Testes: lint 0 erros, vitest 67 aprovados, build OK.
  - **Configurado no servidor (09/dez noite):** par VAPID gerado; `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` gravados como secrets das Edge Functions (privada nunca em arquivo do repo; o arquivo temporário foi apagado). Pública em `.env.production` (commitada, é pública) para o build do Cloudflare. Deploy feito: `send-push-notification` e `billing-reminders` (`--no-verify-jwt`), `admin-set-courtesy`, `create-mp-subscription` e `send-invite-email`; smoke test: sem usuário/segredo todas devolvem 401. **Falta:** aplicar a 010 (e 008, 009, 011) no SQL Editor, agendar o cron `daily` do push (`PUSH_SETUP.md`) e testar recebimento num aparelho real (Android Chrome e iOS 16.4+ com o app instalado) — não testado ponta a ponta aqui (headless não recebe push real).

- **09/dez/2026 (noite) — Fluxo de senha (esqueci / redefinir / alterar):**
  - **Esqueci minha senha** na tela de entrar (`AuthPage`, também por `?esqueci=1`): chama `sendPasswordReset` (link único com expiração do Supabase Auth para `/app/redefinir-senha`); resposta igual com ou sem conta.
  - **`/app/redefinir-senha`** (`ResetPasswordPage`): o Auth valida o token do endereço (`detectSessionInUrl`); o tipo do link é lido no carregamento (`RECOVERY_LINK_DETECTED` / `AUTH_LINK_ERROR` em `src/lib/supabase.ts`) porque o evento `PASSWORD_RECOVERY` pode vir antes da página montar. Link inválido/expirado/usado mostra erro e "Pedir novo link". Senha nova (mín. 8 + confirmação) via `completePasswordRecovery`, que encerra todas as sessões (`signOut global`) e volta para entrar.
  - **Alterar senha logado** (`/app/personal/senha`, `/app/aluno/senha`, `/app/admin/senha`, item "Alterar senha" no menu): `changeMyPassword` confirma a senha atual (re-login) antes de `updateMyPassword`; erros do Auth traduzidos (`mapPasswordError`).
  - Mensagens do `dataService` agora apontam para "Esqueci minha senha" na tela de entrar (o link existe). Template `supabase/email-templates/reset-password.html` (aba Reset Password).
  - **Pendente no painel (bloqueado para o agente):** Authentication > URL Configuration está com Site URL `http://localhost:3000` e Redirect URLs vazio — links de confirmação e de redefinição caem em localhost. Ajustar Site URL para `https://focforma.focsmart.com.br/app` e Redirect URLs `https://focforma.focsmart.com.br/**`.
  - **Verificação:** Vitest 83/83 (esqueci envia link; redefinir com link válido, confirmação errada e link expirado; alterar senha exige atual e confirmação; validações do dataService), build OK, tela de link expirado conferida no build em Chromium 390px. E-mail real de recuperação NÃO testado (depende do ajuste de URL acima).

- **09/dez/2026 (noite) — Offline-first de verdade (bug: PWA em branco sem rede e pedindo login ao voltar):**
  - Causa: `getSessionUser()` usava `auth.getUser()` (exige rede) + busca do perfil; offline virava "sem usuário" (tela em branco e depois `/entrar`).
  - **Sessão offline:** `getSession()` (armazenamento local, sem rede) é a verificação primária; se o token venceu sem rede, lê a sessão salva `sb-*-auth-token` (`readStoredAuthUser`). Com rede valida com `getUser()`; só devolve null quando não há sessão ou o servidor recusa. Falha de rede nunca desloga. Ao voltar a rede, `AuthContext` revalida em segundo plano sem pedir login.
  - **Dados offline** (`src/lib/offlineStore.ts`, localStorage por usuário, limpo no logout): perfil, alunos, ficha, exercícios, check-ins, avaliações e status da assinatura via `offlineRead` (servidor com cache; sem rede devolve o cache). A RPC de assinatura sem rede não cai mais no "sem assinatura".
  - **Check-in offline:** `upsertCheckin` sem rede vai para a fila (`checkin-queue`, 1 por aluno/exercício/dia), aparece na lista na hora e é enviada por `flushPendingCheckins` quando a rede volta (e a cada sessão validada online).
  - **Service Worker:** app shell precacheado + `navigateFallback: /index.html` confirmados; loader no lugar do `null` em `/app`.
  - **Verificação real:** `scripts/e2e-offline.mjs` (Chromium + SW do build de produção, Supabase simulado): login, SW controlando, rede desligada, recarregar abre o treino (sem branco, sem login), `/app` direto abre pelo SW, check-in offline entra na fila e sobrevive a recarga, rede de volta sincroniza sem pedir login, recarregar continua logado — 8/8. O mesmo teste no código anterior falha exatamente no passo de recarregar offline. Vitest 88/88, build OK.
  - **Endurecimento do cache (revisão de segurança):** avaliações (anamnese, URLs de fotos) e dados do cartão fora do cache; itens expiram em 30 dias; limpeza no `SIGNED_OUT`, na sessão recusada pelo servidor e na redefinição de senha; nada é cacheado no modo Ver como. E2E offline repetido: 8/8.

- **09/dez/2026 (noite) — "Ver como" no `/admin` (migração 012):**
  - Painel "Ver como" (`ViewAsPanel`, só para role admin): escolhe Personal ou Aluno e a pessoa específica (só quem tem conta). `getViewAsUser` lê o perfil com a sessão do PRÓPRIO admin (RLS de leitura) — nenhuma sessão nem credencial do outro usuário é criada.
  - `AuthContext`: `user` passa a ser o perfil visualizado, `realUser` o admin; estado em `sessionStorage` (só vale se o usuário real for admin). `RoleRoute` não aplica paywall no modo (a assinatura consultada seria a do admin).
  - **Somente leitura:** todo método do `dataService` que grava é bloqueado no cliente enquanto o modo está ativo ("Modo Ver como é somente leitura..."); logs, push e fila offline ficam mudos. O banco já não deixa o admin gravar dados de personal/aluno (políticas de leitura).
  - Banner fixo "Você está vendo como Aluno/Personal — modo de teste" com "Sair e voltar ao admin".
  - Migração 012: leitura do admin em `workout_days` e `workout_exercises` (sem ela a ficha aparecia vazia). Telas cujas tabelas não têm leitura do admin (ex.: comunidade, modelos) aparecem vazias no modo.
  - **Verificação:** Vitest 92/92 (ver como aluno com banner, gravação bloqueada e volta ao admin; ver como personal sem paywall e sem gravar; personal não vê o controle; `getViewAsUser` recusa não-admin), build OK.

- **09/dez/2026 (noite) — Mensagens claras de CPF/CREF no cadastro:** o Supabase Auth esconde o motivo da trigger e devolve só "Database error saving new user". Agora: CPF (dígito verificador), consentimento e CREF são validados no frontend antes da chamada (erro no campo ao completar 11 dígitos ou ao sair do campo incompleto); mensagens únicas em `src/domain/cpf.ts` / `cref.ts` ("CPF inválido, confira os números.", "Este CPF já tem uma conta...", "Autorize o uso do CPF para continuar.", "CREF inválido, use o formato 012345-G/UF."); `mapSignupError` traduz os códigos do banco e, como o resto já foi validado, "Database error saving new user" vira "Este CPF já tem uma conta"; erro técnico do banco nunca chega ao usuário. Vitest 94/94.

- **09/dez/2026 (noite) — Confirmação de e-mail do personal leva direto ao Mercado Pago:**
  - `emailRedirectTo` do cadastro de personal agora é `/app/personal/ativar` (`TrainerActivationPage`): com a sessão aberta pelo link, consulta a assinatura; quem já tem acesso (cortesia/teste/ativa) vai ao painel; senão chama `create-mp-subscription` e abre o `init_point` na hora. Falha ao abrir leva para `/app/personal/assinatura?checkout=falhou`; link inválido/expirado mostra "Entrar".
  - "Minha Assinatura": aviso "pagamento não concluído / não foi possível abrir" com "Tentar de novo" (volta do MP sem pagar via `back_url ?retorno=mp`, ou falha). Corrigido bug antigo: limpar `?retorno=mp` da URL cancelava a rechecagem de 4 s do status.
  - **Depende do painel do Supabase:** Redirect URLs precisa liberar `https://focforma.focsmart.com.br/**` (inclui `/app/personal/ativar`); sem isso o Auth ignora o redirect e manda para o Site URL (era o "botão abre a página inicial").
  - **Verificação:** `scripts/e2e-activation.mjs` (Chromium, build de produção, Supabase/MP simulados): cadastro manda `redirect_to=/app/personal/ativar`; link de confirmação abre o checkout sozinho; volta sem pagar mostra "Tentar de novo" e reabre o checkout; falha ao criar a assinatura cai em Minha Assinatura com a conta mantida — 4/4. Vitest 97/97, build OK.

- **09-10/dez/2026 — Auditoria de fluxos (`AUDITORIA-FLUXOS.md`), bloco 0+1:**
  - **0) Migrações conferidas no banco:** 008, 009, 010 e 011 estavam aplicadas; 012 faltava (`days_admin_select`/`wex_admin_select`) — aplicada e revalidada.
  - **A1:** cancelar no MP não corta mais o acesso já pago: ativo com período vigente (ou teste grátis vigente) continua até o fim com `cancel_at_period_end=true` (`_shared/billingRules.ts`); `billing-reminders` (e) vira `cancelado` quando o período vence.
  - **A2:** cancelar, inadimplente, excluir assinatura e excluir personal passam pela Edge Function `admin-set-courtesy` (agora com `action`), que cancela o preapproval no MP antes; se o MP falhar nada muda. Migração 013: trigger `guard_subscription_requires_mp_cancel` recusa (para chamadas de usuário, inclusive admin) virar cortesia/cancelado/inadimplente ou excluir com preapproval possivelmente vivo — substitui a trava da 011.
  - **A11:** a exclusão pelo `/admin` funcionava (apaga `auth.users`); a conta de teste `+teste` era um usuário do Auth SEM perfil (cadastro antigo sem CPF, travado) e por isso não aparecia no painel. Novo painel "Contas sem perfil" (RPC `admin_list_auth_orphans`, 013) para excluir de verdade. Cadastro repetido (Supabase devolve 200 com `identities` vazio) agora mostra "Essa conta já existe. Entre com sua senha..." em vez de "Conta criada".
  - Verificação: 013 testada 2x em Postgres 16 local (trava admin/usuário, passagem da service role, listagem só admin); Vitest 106/106; build OK. Deploy: 013 aplicada, `admin-set-courtesy`, `mercadopago-webhook` e `billing-reminders` publicadas (sem token/assinatura: 401).
  - **Bloco 2 (A3, A4) — migração 014, aplicada:** trigger `guard_profile_role_change` — o papel só muda pelo admin ou pelo provisionamento do Auth (fecha o furo personal↔aluno por API). Trigger `guard_student_self_update` — o aluno só altera phone, birth_date, sex, goal, onboarding_*, consentimentos LGPD e invite_status para 'ativo' (compara a linha inteira menos a lista permitida); personal dono, admin e RPCs de vínculo seguem normais. Testada 2x em Postgres 16 local.
  - **Bloco 3 (A5, A6) — migração 015, aplicada:** RPC `save_workout_plan` salva a ficha numa transação: valida dono, conteúdo e paywall (SECURITY DEFINER reaplica `has_active_trainer_subscription`), atualiza divisões/exercícios NO LUGAR pelos ids, insere os novos e apaga só os removidos, e deixa uma única ficha ativa por aluno. Achado extra: `workout_checkins` tem ON DELETE CASCADE em `workout_days`/`workout_exercises`, então o "apagar tudo e reinserir" antigo apagava o histórico de check-ins a cada edição — agora só some o histórico de um exercício removido da ficha. Construtor: validação antes de salvar, mantém a divisão aberta após salvar, lote aluno a aluno com resumo de falhas, recarrega a ficha aberta e só lista alunos ativos. Testes em Postgres 16 local (histórico preservado, 1 ficha ativa, validações, aluno de outro personal, sem assinatura) + Vitest 107/107.
  - **Bloco 4 (A7–A10) — migração 016, aplicada:** A7 `src/lib/dates.ts` (`todayIsoLocal`, `currentMonthIsoLocal`, `addDaysToIsoDate`, fuso America/Sao_Paulo) em todos os pontos que usavam `toISOString().slice` (treino do dia, check-in, ficha, pagamentos, avaliações, comunidade, painel, gamificação). A8 status da assinatura em cache vale só 48 h (resto 30 dias). A9 sessão que cai sozinha (SIGNED_OUT / recusa do servidor) preserva a fila de check-ins; logout explícito tenta enviar a fila e depois limpa tudo. A10 índice único `workout_checkins (student_id, workout_exercise_id, performed_date)` (com deduplicação prévia; produção tinha 0 duplicatas) + `saveCheckinOnline` com upsert `onConflict`. Vitest 112/112; E2E offline 8/8 e ativação 4/4 repetidos.
  - **Bloco 5 (M1–M4) — migração 017, aplicada:** M1 validação do check-in no app (carga ≥ 0, RPE 1–10, séries inteiras) e no banco (`workout_checkins_load_nonnegative`), erros do banco em pt-BR; validação da ficha já no bloco 3. M2 login distingue "Confirme seu e-mail antes de entrar" (com "Reenviar e-mail de confirmação", link para `/app/personal/ativar`), sem conexão e excesso de tentativas. M3 alterar senha encerra as sessões nos outros aparelhos (`signOut({ scope: 'others' })`). M4 check-in offline recusado pelo servidor não é mais descartado: fica marcado com o erro, aparece para o aluno ("Tentar enviar de novo" / "Descartar") e não é reenviado automaticamente. Revisão de segurança: a fila offline expira em 7 dias e é apagada quando o servidor diz que a conta não existe mais. Vitest 115/115.
  - **Bloco 6 (M6–M10) — migração 018, aplicada:** M7 (decisão de produto) vínculo aluno-personal SÓ com aceite explícito: `link_student_self_by_email` não vincula mais, só devolve o vínculo existente; `list_my_pending_invites` (e-mail confirmado) + `PendingInvitesCard` na tela do aluno sem personal ("Aceitar convite"). M6 índice único `students (trainer_id, lower(email))` + mensagem "Você já tem um aluno com este e-mail". M8 cadastro pelo convite confere o retorno de `accept_student_invite` (sem aceite = erro, não entra no app). M9 MRR só de pagantes (ativo, período vigente, valor > 0, um por personal); "Receita total acumulada" = mensalidades pagas + faturas B2B aprovadas (não mais + MRR); série mensal B2B pelas faturas aprovadas; `trainer_subscriptions.cancelled_at` gravado pelo webhook, billing-reminders e admin. M10 excluir personal avisa em vermelho que apaga os N alunos e o histórico deles (e exige digitar o e-mail). Vitest 117/117; Edge Functions republicadas.
  - **Bloco 7a (M11, M16–M19, M21, M22, M24) — migração 019, aplicada; 4 Edge Functions republicadas:** M11 cortesia (Edge e cadastro) limpa `provider_subscription_id` e campos de cobrança/dunning. M16 checkout com chave de idempotência estável por personal + preapproval anterior, e a antiga só é cancelada depois que a nova existe. M17 reentrega de pagamento já aprovado não estende o período. M18 preapproval autorizada depois de teste vencido vai para 'pendente' (sem os 2 dias provisórios). M19 billing-reminders (f): 'ativo' com período vencido há > 2 dias sem renovação aprovada vira inadimplente + e-mail/push. M21 políticas `*_admin_select` (exercises, assessment_photos, lgpd_consents, workout_templates, community_*, challenge_participants, home_sessions) para o Ver como. M22 concessões pendentes de quem já tem conta mostram "Conta já existe: aplicar agora" (Edge cancela o MP + `admin_redeem_courtesy_grant`). M24 pagamento sem assinatura tenta achar o personal pela fatura e, se parecer do FOC Forma, registra alerta. Webhook/checkout NÃO testados contra o MP real (tipos checados; 019 testada em Postgres local). Vitest 118/118.
  - **Bloco 7b (M12–M15, M20, M23):** M12 `cacheSet` devolve falha e o check-in offline avisa "Sem espaço no aparelho" em vez de fingir que salvou. M13 check-in online substitui o pendente do mesmo dia na fila e envia o resto na hora. M14 sem rede e sem status em cache o paywall não bloqueia (`offlineUnknown`; o servidor segue exigindo assinatura para gravar). M15 "Database error saving new user" volta a ser mensagem NEUTRA (substitui a decisão anterior de dizer "Este CPF já tem uma conta": sem evidência e evitando confirmar CPF a terceiros), erro real no log. M20 desmarcar série/exercício grava (concluído=falso, séries corretas) e cada série marcada já é gravada (parciais sobrevivem à recarga). M23 checkout mostra o motivo real (sessão expirada, MP fora, sem conexão). Vitest 122/122; E2E offline 8/8 e ativação 4/4.
  - **Bloco 8 (baixos) — migração 020, aplicada; billing-reminders republicada:** convites expiram em 30 dias (`invite_expires_at`, trigger renova ao gerar novo link; get/accept/list ignoram vencidos) + botão "Gerar novo link" nos convites pendentes; default da assinatura 'pendente'/R$ 39,90; admin só LÊ `trainer_subscriptions` (escrita só por RPC/Edge — cobre também INSERT de cortesia); personal legado sem CPF consegue entrar (perfil criado sem CPF, onboarding exige CPF; CREF só validado se informado). App: modelo com trava de duplo clique e validação; remover divisão (com aviso de histórico); confirmação ao excluir modelo; `deleteWorkoutTemplate` checa papel; senha mínima 8 em novos cadastros/convite (login aceita senhas antigas); validação de CPF/CREF/consentimento/Turnstile também nas páginas `/assinar` e convite; erro cru do Postgres no cadastro com sessão vira mensagem; `cpfRegistered` fail-closed; convite com sessão de outro e-mail explica o motivo; recuperação de senha espera 15 s e reconfere a sessão; desempate por `created_at` no histórico de carga; data obrigatória para trial/carência no admin; promover a admin exige digitar o e-mail; `listAssessments` filtra por alunos acompanhados; "R$ 0,00" padronizado; SQL do pg_cron versionado em `supabase/cron/schedule_jobs.sql` (nomes/horários iguais aos jobs já existentes em produção, segredo via Vault); teste vencido sem `trial_starts_at` não fica preso por fatura antiga. Já resolvidos antes: lote só ativos (b3), séries parciais (M20), vínculo automático (M7). Duração do check-in: o painel usa o MAIOR valor do dia (= duração da sessão), então gravar a duração da sessão em cada check-in não distorce. Observação: o cache offline guarda dados de treino do aluno (fichas, cargas, observações) sem criptografia, por até 30 dias (assinatura 48 h, fila 7 dias), apagado no logout — "sem dados sensíveis" nos commits anteriores era impreciso.
  - **Correção pós-revisão de segurança da 020 (migração 021, aplicada; create-mp-subscription republicada):** a 020 deixava QUALQUER conta sem perfil criar o próprio perfil de personal sem CPF (ex.: conta nova criada direto pela API sem metadados) e abrir o teste grátis. Agora só contas criadas antes de 10/dez/2026 00:00 UTC (anteriores à exigência de CPF — em produção só existe 1, a `+teste`) usam esse caminho; as demais seguem exigindo CPF. E o checkout passou a exigir CPF registrado (`cpf_obrigatorio`, mensagem no app). Testada em Postgres local (conta nova recusada, conta antiga aceita).
  - **Migração 022 (aplicada):** o corte por data da 021 virou lista explícita — tabela `legacy_trainer_accounts` (RLS ligado, sem acesso de cliente) com só a conta `+teste` (`7aa2b5d7-5e0b-47af-9342-68196ae208f7`); `guard_trainer_profile_identity` só deixa criar perfil de personal sem CPF para quem está na lista. Se a `+teste` for excluída, sai da lista em cascata. Testada 2x em Postgres local (conta antiga não listada e conta nova recusadas, listada aceita).
  - **A12 — migração 023 (aplicada):** Edge Functions davam "permission denied for table profiles" (checkout 500): nenhuma tabela do `public` tinha GRANT para `service_role` (o RLS é ignorado, o GRANT não). GRANT de SELECT/INSERT/UPDATE/DELETE em todas as tabelas, USAGE/SELECT nas sequences e EXECUTE nas functions + `alter default privileges` (dono `postgres`) para objetos futuros. Conferido em produção: 28/28 tabelas com GRANT e `set role service_role` lê `profiles`. Checkout testado pelo Samuel em 10/dez: abriu o Mercado Pago. Regra: migrações novas que criarem tabela pelo SQL Editor com outro dono devem incluir o GRANT para `service_role`.
  - **Checkout 502 `mp_400 User bad request` (10/dez):** `mpFetch` agora registra no log o corpo completo do erro do MP (`[mercadopago] erro` com method, path, status e body com `cause[]`; nunca headers/token) e guarda o corpo em `MercadoPagoError.body`. Payload do `POST /preapproval` conferido com a referência oficial (reason, external_reference, payer_email, back_url, auto_recurring com `free_trial`, `status: pending` são aceitos sem plano); `reason` trocado para ASCII (`FOC Forma Personal - Alunos Ilimitados`). Se o MP recusar por pagador = recebedor (e-mail da própria conta do MP, inclusive variante com +), a função devolve 400 `pagador_igual_recebedor` e o app explica. `create-mp-subscription` republicada; as outras funções que usam `mpFetch` ganham o log no próximo deploy.
  - **Checkout `mp_400 User bad request` sem `cause` (10/dez, 12:41):** o MP devolveu só `{"message":"User bad request","status":400}`, então a detecção por texto não pegava. A conta de teste usada (`aiucmt.kiaaivmtq+teste@gmail.com`) é variante do e-mail da conta MP que recebe. Agora `create-mp-subscription` lê a conta do token (`GET /users/me`, guardada na instância) e, ANTES do `POST /preapproval`, compara pagador e recebedor por identidade de e-mail (`emailIdentity`: minúsculas, sem `+tag`, sem pontos no Gmail) — se for a mesma, devolve 400 `pagador_igual_recebedor` sem chamar o MP. Na recusa do MP, o log `POST /preapproval recusado` traz o corpo enviado (e-mail mascarado), o erro do MP, o tipo da credencial (prefixo `TEST-`/`APP_USR-`, nunca o valor), o `site_id` do recebedor e se pagador = recebedor. Payload conferido com a referência oficial (free_trial, status pending, back_url https). Teste ponta a ponta com e-mail diferente da conta MP: a fazer pelo Samuel (criar personal exige CPF real e confirmação de e-mail).
- **10/dez/2026 — Telefone com máscara e validação:** `src/domain/phone.ts` (`phoneDigits`, `formatPhone`, `phoneError`, `assertValidPhone`) + `src/components/PhoneInput.tsx` (`type=tel`, `inputMode=numeric`, só dígitos — letra digitada ou colada não entra —, máscara progressiva `(00) 00000-0000` / `(00) 0000-0000`, erro ao sair do campo). Envio exige 10 ou 11 dígitos ("Digite o DDD + número com 10 ou 11 dígitos."). Aplicado em: `/assinar` (personal), onboarding do personal e do aluno, cadastro de aluno pelo personal, Perfil Público e solicitação no perfil público. `StudentSignUpPage`/convite não têm telefone; admin só exibe. Banco: colunas `phone`/`requester_phone` são `text` (sem truncamento). Telefone salvo formatado. Testes: Vitest 129/129 (unit + `/assinar` com letras, 4 dígitos barrado, 11 dígitos passa) e Chromium real no build. Também corrigido: o teste `mpEmail` importava arquivo com `Deno` e quebrava o `tsc -b` (build do Cloudflare) — helpers movidos para `_shared/mpEmail.ts`.
- **10/dez/2026 — Consultoria agendada (`foc-forma-consultoria.md`, migração 024, aplicada; Edge Function `consultoria-notify`):**
  - **Fluxo:** aluno logado (conta grátis) toca "Agendar consultoria" no perfil público `/app/p/:slug` (sem login: "Entrar", que volta ao perfil via `?voltar=/app/p/<slug>`, ou "Criar conta grátis") ou, se já é aluno, "Agendar consultoria com meu personal" em `/app/aluno/consultorias`; escolhe data/hora, modo (online/presencial) e objetivo; nasce `solicitada`. Personal vê em `/app/personal/consultorias` (abas Pendentes / Próximas / Histórico): confirma colando o link da sala (Meet/Zoom criado por ele, só `https://`) ou o local, ou recusa com mensagem + horário sugerido (o aluno tem "Pedir no horário sugerido"). Personal também agenda direto para aluno com conta (já nasce confirmada). "Entrar na consultoria" libera 15 min antes e some 30 min depois do fim. Personal marca como realizada (a partir de 15 min antes) com anotações (o aluno também vê) e usa "Criar treino para este aluno": abre `/app/personal/treinos?aluno=<id>`; se a pessoa ainda não é aluna dele, cadastra com convite (vínculo só no aceite, M7). Cancelamento pelos dois lados. Sem vídeo embutido (custo zero).
  - **Banco (024):** tabela `consultorias` (nomes da spec + `aluno_nome/aluno_email/personal_nome` copiados no pedido, `resposta_personal`, `horario_sugerido`, `motivo_cancelamento`, `cancelado_por`, `criado_por`, `lembrete_enviado_em`). RLS só SELECT (personal as dele, aluno as dele, admin todas); cliente sem INSERT/UPDATE/DELETE — tudo por RPC SECURITY DEFINER (`solicitar_consultoria`, `personal_agendar_consultoria`, `confirmar_consultoria`, `recusar_consultoria`, `cancelar_consultoria`, `concluir_consultoria`) que conferem dono, status, horário (30 min a 120 dias para o aluno), link https, sobreposição de horário confirmado do personal e assinatura ativa (aluno só agenda com personal pagante/isento e com perfil público ou que já seja o dele; limite de 3 pedidos abertos por personal e 10/dia). Testes: `supabase/tests/024_consultorias_*.sql` em Postgres 16 local (2x idempotente) e em PRODUÇÃO dentro de transação desfeita (usuários fictícios, 0 resíduo): A2/P2 não veem, insert direto negado, P2 não confirma, fluxo solicitar → confirmar → realizada ok.
  - **Avisos (push + e-mail Resend):** o app chama `consultoria-notify` após cada ação; o servidor deriva destinatário e texto do STATUS atual (pedido → personal; confirmada/recusada → aluno; cancelada → a outra parte), com anti-duplicidade em `push_notification_log` (categoria `consultoria`; e-mail com prefixo `email:`). Lembrete 1 h antes para os dois: cron `focforma-consultoria-lembretes` (`*/10 * * * *`, criado em produção, chamada de teste 200). Push respeita só o liga/desliga geral (sem chave própria de preferência). Entrega real de push/e-mail NÃO testada em aparelho.
  - **Correção:** `supabase/cron/schedule_jobs.sql` usava o segredo do Vault `cron_secret`; em produção o nome é `billing_cron_secret` (corrigido em todos os jobs do arquivo).
  - Vitest 140/140 (fluxo completo com banco em memória: perfil público → confirmar com link → Entrar → realizada → builder com o aluno; recusa com sugestão; cancelamento; aluno existente; personal agenda direto; visitante sem login), tsc 0, build OK.
- **11/dez/2026 — Teste ponta a ponta da consultoria em produção** (`TESTE-CONSULTORIA-RELATORIO.md`, contas fictícias `aiucmt.kiaaivmtq+…-teste@gmail.com` apagadas no fim): itens 1–9 passaram. Correções publicadas:
  - **F1:** Privacidade do aluno sem personal mostra as notificações.
  - **F2:** a ativação mostra o motivo real do checkout (ex.: pagador = recebedor; nenhum `+alias` da conta MP consegue pagar).
  - **F3:** a confirmação do aluno vai para `/app/entrar?confirmado=1` com aviso, segue direto se a sessão abriu e volta ao perfil público via `?voltar=` (só `/app/p/<slug>`, `safeReturnPath`).
  - **F4:** o pedido no horário sugerido mantém modo e objetivo.
  - **F5 (decisão do Samuel: NUNCA inventar dados do aluno), migração 025:** `students.birth_date`/`sex` aceitam NULL; `profiles.birth_date`/`sex` guardam o que o aluno sem personal informa no passo "Complete seus dados" (`StudentBasicDataStep`, antes das telas de aluno). O assistente do aluno vinculado exige os dois campos, sem padrão. No aceite do convite, a ficha recebe os dados do perfil. O cadastro manual do personal deixa opcional ("Não informado"). A avaliação exige os dados reais e a lista/PDF mostram "não informado" (`formatAgeSex`). Removidos os 1995-01-01/F de "Criar treino" e "Quero treinar com ele".
  - **Migração 026 (revisão de segurança):** a cópia só ocorre quando o próprio aluno se vincula, e o trigger `guard_student_user_link` impede o personal de gravar `students.user_id` (vínculo só com aceite, M7), erro `VINCULO_SO_COM_ACEITE`.
- **11/dez/2026 — Push real validado no celular do Samuel (Android):** o cartão de notificações agora aparece também para o dono/admin no `/admin` (commit `61f95d6`). Consultorias entrou na barra inferior do celular (`f4e17b1`). Teste com a função temporária `push-teste-temp` (protegida pelo segredo do cron e chamada de dentro do banco), apagada depois do teste e nunca commitada: FCM respondeu `201` às 03:11:22 e 03:11:34 UTC, e o Samuel confirmou que a notificação chegou.
