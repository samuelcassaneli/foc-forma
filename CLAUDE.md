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
2. Samuel cria o projeto no Supabase (conta dele) e entrega as chaves via
   Secure Vault (anon key para o app; service role NUNCA no frontend).
3. Samuel confirma o uso dos GIFs do ExerciseDB V1 (ver "ATENÇÃO" acima).

## Decisões
- (preencher conforme o trabalho avança)

- Nome escolhido 09/dez/2026: FOC Forma (Samuel). Build com agy iniciado em 09/dez.
