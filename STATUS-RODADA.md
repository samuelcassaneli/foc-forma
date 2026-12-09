# FOC Forma — Status da rodada atual (para continuar)

**Data:** 2026-12-09 ~17:25 (-03). **Último commit:** `f5fb153` (painel do dono /admin, migração 006).
**Onde parou:** o agy (Antigravity) estourou a cota de TODOS os modelos (Gemini Neon/Carbon/Hydrogen = balde único, reseta ~18:13; Claude Sonnet/Opus = balde único, reseta ~22:09). Trocado para Claude Code (`claude` no tmux `foc-forma`). Nada foi perdido: 33 arquivos em andamento, não commitados, salvos no disco.

## RESULTADO (Claude Code, 09/dez noite)

Rodada CONCLUÍDA no código: itens 1–12 implementados, testados (lint, 46 testes, build) e registrados no CLAUDE.md (Decisões, 09/dez noite). Falta só a parte operacional listada em "Pendências" abaixo + `MERCADOPAGO_SETUP.md`.

## O que foi pedido nesta rodada (tudo junto)

1. **Fechar o cadastro aberto:** nenhum cadastro livre de personal. Personal só pela landing + paywall.
2. **Aluno grátis com CPF:** o aluno PODE criar conta grátis, com CPF obrigatório e validado (formato + dígitos verificadores), 1 CPF = 1 conta (UNIQUE). Anti-robô: Turnstile + confirmação de e-mail + limite por IP. CPF é dado sensível (LGPD): nunca exibir para outros usuários, proteger com RLS (só o próprio usuário e o admin leem), pedir consentimento explícito no cadastro.
3. **Busca por perto:** o aluno habilita a localização exata (Geolocation API, com permissão) e o diretório ordena/filtra personais por distância. O personal informa a localização no onboarding e o app guarda as coordenadas (latitude/longitude). Mostrar a distância (ex.: 2,3 km) e a cidade/bairro, sem expor o endereço exato do personal. A localização exata do aluno é usada só para a busca (não armazenar nem compartilhar sem consentimento).
4. **Divisão de URL:** landing page na raiz `focforma.focsmart.com.br/` e o PWA do app em `focforma.focsmart.com.br/app`. Atualizar manifest `start_url`/`scope`, roteamento e Vite base.
5. **Landing page na raiz:** benefícios, como funciona, preço, CTA de assinar. Padrão FOC Smart, sem emoji/neon.
6. **Paywall hard:** personal sem assinatura ativa NÃO usa o app; vê benefícios, preço e "Assinar". Acesso libera só após assinatura ativa.
7. **Preço aprovado:** R$ 39,90/mês (personal, aluno ilimitado) + 7 dias grátis para testar. Mostrar o preço e a comparação (R$ 10 a menos que os R$ 49,90 do concorrente — sem mencionar o nome dele).
8. **Pagamento: Mercado Pago** (não Stripe). Backend seguro guarda o Access Token (NUNCA no frontend nem commitado): preferir Supabase Edge Function (ou Cloudflare Worker) que cria a assinatura/plano de R$ 39,90 com trial de 7 dias e devolve o link de checkout (init_point). Frontend redireciona o personal para o checkout do Mercado Pago. Webhook do Mercado Pago ativa a assinatura no Supabase quando o pagamento é aprovado e bloqueia quando cancela/atrasa.
9. **Login do dono isento:** o login do Samuel (`samuel@focsmart.com.br`) e a conta admin sempre funcionam e nunca veem o paywall (allowlist por e-mail/papel no backend e no frontend).
10. **Segurança e lembretes de cobrança:** o app NUNCA vê nem armazena número de cartão (PCI via Mercado Pago — só token/ID). O personal pode trocar o cartão na área de assinatura (via Mercado Pago, link seguro). Avisar o personal 15 e 7 dias antes do cartão vencer e da assinatura renovar, por e-mail e por aviso dentro do app. Falha de pagamento (dunning): avisar na hora, tentar de novo automaticamente, dar 7 dias de carência antes de bloquear, com aviso claro e botão para atualizar o cartão. Histórico de cobranças/faturas no painel do personal e no /admin. Usar os webhooks/notificações do Mercado Pago.
11. **Migração 007:** criar `007_trainer_subscriptions_paywall.sql` (assinaturas do personal/status). A migração 006 (admin + logs) já foi commitada em `f5fb153` mas AINDA NÃO foi aplicada no Supabase — precisa rodar no SQL Editor, junto com a 007 quando pronta.
12. **Registrar tudo no CLAUDE.md, testar (lint, testes, build, E2E), commitar e dar push.** Não recriar nada do zero — aproveitar o que já foi feito.

## Decisões já tomadas (não mudar sem o Samuel)

- Produto: FOC Forma (app de personal trainer), PWA web. APK esquecido por enquanto.
- Modelo: cobra do personal, aluno ilimitado, mais barato que R$ 49,90.
- Preço: R$ 39,90/mês + 7 dias grátis. Provedor: Mercado Pago.
- URL: landing na raiz, app em `/app`.
- Aluno: conta grátis com CPF (1 CPF = 1 pessoa). Personal: só com assinatura.
- Supabase projeto: ref `sfeqenjhqnktidqnacvg`, URL `https://sfeqenjhqnktidqnacvg.supabase.co`. PWA: `https://focforma.focsmart.com.br`, Cloudflare Pages projeto `foc-forma`, repo `samuelcassaneli/foc-forma`, branch `main` (deploy automático a cada push).
- Login do Samuel (personal/dono): `samuel@focsmart.com.br` (senha do modo demo). Login de teste aluno: `aluno@focforma.demo` (mesma senha). NÃO apagar esses logins sem confirmar com o Samuel.
- Padrão FOC Smart: paleta `#f7f8f7` / `#16181C` / `#35C8D8`, Inter + Space Grotesk, sem emoji/neon.

## O que já está pronto (commitado)

- `f5fb153` — painel do dono `/admin` protegido (RBAC + RLS + anti-escalação), financeiro, usuários p/ suporte e logs (migração 006). Falta: aplicar a migração 006 no Supabase e criar a conta admin do Samuel (ele vai criar via card seguro quando o painel estiver pronto).
- `b9c44ea` — fluxo de convite com QR, diretório de personais, solicitações, onboarding duplo (personal + aluno) com instalação PWA.
- `aac1010`, `ec6b177`, `c8e0d30`, `3507e3d` — comunidade, modelos, 44 exercícios, check-ins realtime, gamificação, pagamentos personal/aluno, ícones PWA.
- Migrações 002–005 já aplicadas no Supabase (via SQL Editor, 2026-12-09 16:36).

## O que está em andamento (33 arquivos, NÃO commitados)

Modificados: `.env.example`, `CLAUDE.md`, `index.html`, `src/App.tsx`, `src/components/AppShell.tsx`, `src/components/EmptyStudentState.tsx`, `src/components/InviteQrPanel.tsx`, `src/context/AuthContext.tsx`, `src/main.tsx`, `src/pages/AuthPage.tsx`, `src/pages/FindTrainerDirectoryPage.tsx`, `src/pages/PublicTrainerProfilePage.tsx`, `src/pages/StudentInvitePage.tsx`, `src/pages/student/StudentWorkoutPage.tsx`, `src/pages/trainer/PublicProfileSettingsPage.tsx`, `src/pages/trainer/StudentsPage.tsx`, `src/pages/trainer/TrainerDashboardPage.tsx`, `src/services/dataService.ts`, `src/types/domain.ts`, `vite.config.ts`.

Novos (não rastreados): `src/components/TrainerPaywallGate.tsx`, `src/domain/billingAlerts.ts` + `billingAlerts.test.ts`, `src/domain/cpf.ts` + `cpf.test.ts`, `src/domain/geo.ts` + `geo.test.ts`, `src/lib/appBase.ts`, `src/lib/billingConfig.ts`, `src/lib/ownerBypass.ts`, `src/pages/LandingPage.tsx`, `src/pages/SubscribePage.tsx`, `supabase/migrations/007_trainer_subscriptions_paywall.sql`.

## Pendências (depois de terminar a rodada)

- Aplicar as migrações 006 e 007 no Supabase (SQL Editor, navegador, sessão Environment 1).
- Credenciais do Mercado Pago (Access Token + Public Key): o Samuel autorizou acessar a conta Mercado Pago dele pelo navegador para obter. Não há login do Mercado Pago salvo no Vault — ele precisará entrar quando o navegador pedir. Guardar como segredo (variável de ambiente da Edge Function/Worker), nunca no repo.
- Criar a conta admin do Samuel (via card seguro) quando o painel estiver pronto.
- Confirmar que o e-mail de confirmação do Supabase chega (SMTP gratuito tem limite ~2/h; pode precisar de SMTP próprio depois).
- Verificar o PWA no ar após o push (manifest, sw.js, rotas novas) e avisar o Samuel.

## Regras do Samuel (resumo)

- Executor autônomo: avançar sem confirmar cada etapa; parar só por bloqueio de login, captcha ou 2FA.
- Programação: agy e Codex CLI (Codex = principal). Agora: Claude Code nesta sessão, por decisão do Samuel (agy sem cota).
- Nunca criar artefatos no ChatGPT; memória fica com o Muse; nada de projeto pessoal no ChatGPT web.
- Economizar tokens do Muse: delegar o máximo para ferramentas externas.
- Nunca sair de nenhuma sessão do navegador nem trocar de ambiente/perfil.
- Instagram só pelo conector interno (API oficial), nunca pelo navegador. Cloudflare só pelo conector.
- Sem emoji e sem neon em material público; paleta sóbria e profissional.
