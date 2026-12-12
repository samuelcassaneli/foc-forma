# FOC Forma — Status da rodada atual (para continuar)

## 12/dez/2026 — QR Pix do banco — PUBLICADO (`a4c9bf2`)

- Imagem do banco como opção adicional; QR do sistema com valor da mensalidade permanece padrão. Leitura local, recorte automático, cinco módulos de margem branca, releitura do recorte e ajuste manual por quatro bordas. Print original não é enviado.
- BR Code/EMV e CRC validados no navegador e no Postgres. Chave extraída, chave alternativa e copia e cola exibidos com rótulos próprios. Avisos para valor ausente/divergente e QR dinâmico sem chave ou com validade definida pelo banco.
- Migração **032 aplicada**, sem backfill ou alteração de perfis/cobranças existentes. Tabela e bucket privados; RLS do proprietário e leitura do aluno limitada à imagem selecionada para a própria cobrança. URL assinada por cinco minutos. Isolamento testado em transação desfeita; zero resíduos fictícios.
- **327/327 testes**, 57 arquivos, suíte isolada com `--maxWorkers=1`; build/typecheck/PWA aprovados. Leitor de QR carregado sob demanda para preservar o limite do cache PWA. Timeouts sob execução concorrente de testes/build/Chromium foram resolvidos na suíte isolada sem mudanças nos fluxos afetados.
- Chromium local: Pix em 375/1440, upload/gravação com falha, recuperação manual, chave extraída/alternativa, valor ausente/fixo/divergente, dinâmico e retorno ao QR do sistema. Animações **28/28**, fullscreen **10/10**, envio da avaliação **375/1440**.
- **Produção confirmada:** bundle `index-DpJsvYAv.js`, build `2026-12-12T15:44:16.431Z`. Pix **4/4** (personal/aluno em 375/1440), animações **28/28**, fullscreen **10/10**, avaliação **375/1440**. Sem erros JS/overflow; APIs simuladas, capturas revisadas. Commit seguinte só de documentação/evidências.
- **Dados do Marcos intocados**: nenhuma leitura/escrita de registros reais, login, conta persistente, mensagem ou pagamento real. APIs simuladas e QRs fictícios gerados localmente. Sem Safari/aparelho físico. Evidências: `docs/verification/2026-12-12-bank-pix/README.md`.

---

## 12/dez/2026 — Fullscreen nativo no primeiro clique — PUBLICADO (`38547e4`)

- Causa confirmada: miniatura abria apenas o modal com tamanho da viewport; `requestFullscreen` ficava restrito ao botão de expandir. Agora o diálogo compartilhado solicita fullscreen na montagem síncrona, sem aguardar animação, uma vez por abertura (inclusive StrictMode).
- Fullscreen do diálogo mantém vídeo inteiro (`object-fit: contain`), pausa, lento/normal, cadência e Fechar. API ausente, exceção ou recusa mantém a prévia grande. Nenhum estilo/animação ou fluxo de avaliação alterado.
- **313/313 testes (54 arquivos)** e build/typecheck/PWA aprovados. Teste de regressão falhou antes da correção (0 chamadas ao abrir) e passou depois. Chromium local confirmou `document.fullscreenElement === diálogo` no primeiro clique, montador/biblioteca em 375/1440; fallbacks ausente/recusado 10/10 cada, motion 28/28 e envio de avaliação 375/1440 aprovados.
- Nenhum dado do Marcos acessado/alterado, nenhuma migração, nenhuma mensagem real enviada. APIs fictícias nos testes; Safari/aparelho físico não testados.
- **Produção confirmada:** bundle `index-Cmctbea8.js`, build `2026-12-12T14:16:29.168Z`. Nativo/sem suporte/recusa: **10/10 cada**, incluindo montador/biblioteca em 375/1440; fullscreen real no primeiro clique verificado pelo elemento do navegador. Motion **28/28**, envio **375/1440**, sem erros JS/overflow. Capturas revisadas.
- Evidências e limites: `docs/verification/2026-12-12-direct-fullscreen/README.md`. O processo dos cenários fullscreen recebeu sinal 143 após todos os PASS e gravação dos relatórios; resultados completos revalidados. Commit seguinte só de documentação/evidências.

---

## 12/dez/2026 — Envio da avaliação — PUBLICADO (`8c9e2fb`)

- Botões de e-mail e WhatsApp na avaliação salva/lista e na aba Avaliação da ficha, com exportação PDF. E-mail ausente é solicitado, validado e salvo antes do envio; endereço existente é confirmado e editável enquanto não há conta ativa. Proteção anterior do e-mail de login preservada e explicada no diálogo.
- Nova Edge Function `send-assessment-email` publicada (ACTIVE, v1): JWT/personal + propriedade da avaliação e do aluno; destinatário, convite e resultados lidos do banco. Template do convite com tabela, variações, recomendações e CTA contextual. PDF real anexado, até 2 MiB, corpo limitado e assinatura/EOF verificados.
- WhatsApp: Web Share com arquivo PDF; cancelamento silencioso. Fallback baixa PDF, abre wa.me e deixa aviso persistente para anexar manualmente, com link para reabrir a conversa.
- Remetente de produção confirmado por digest: **FOC Forma <nao-responda@focsmart.com.br>**, consistente com os convites. Runtime da função: GET 405, POST anônimo 401, nenhum envio.
- **309/309 testes (53 arquivos)** com `npm test -- --maxWorkers=2`; typecheck/build/PWA aprovados. Uma execução anterior teve timeout isolado em `uxPos.test.tsx` (Pular configuração) sob concorrência com build/Chromium; suíte completa passou novamente sem alteração nesse fluxo. Avisos preexistentes jsdom/act e tamanho de bundle registrados.
- Chromium local: envio/arquivo/cancelamento/fallback/ficha em **375/1440**, motion em **28/28 telas/tamanhos**, regressão Rex **8/8** + auto-ficha vinculada/legada. Sem erros JS/overflow; fullscreen e animações preservados. Capturas do template e das ações revisadas.
- **Nenhum dado do Marcos acessado/alterado, nenhuma conta criada e nenhum e-mail real enviado.** APIs fictícias, sem teste em aparelho físico/Safari/WhatsApp real. Sem migração. Evidências: `docs/verification/2026-12-12-assessment-send/README.md`.
- **Produção confirmada às 11:02:** bundle `index-BnHqBRd0.js`, build `2026-12-12T13:59:22.950Z`. Envios **375/1440**, motion **28/28** e Rex **8/8** + auto-ficha vinculada/legada aprovados no domínio público com APIs simuladas. Zero erros JS/overflow; CSS de animações idêntico ao anterior. Commit seguinte só de documentação/evidências.

---


## 12/dez/2026 — Polimento de animações — PUBLICADO (`df407de`)

- Motion consistente: 100/140/180/220/300 ms, easing único e stagger curto. Menus de três pontinhos com entrada/saída, portal e ajuste às bordas; Mais mobile/desktop animados, foco/Esc/setas e alvos de 44 px.
- Modais de vídeo/confirmação com entrada/saída, fundo inerte e retorno de foco. Confirmações de desvincular aluno, remover aula/divisão/modelo e substituir ficha usam o diálogo do sistema. Formulários/seções expansíveis, `details`, toasts (entrada/saída), abas, onboarding, listas, feedback de toque e indicadores do Início polidos.
- `prefers-reduced-motion` desliga os efeitos e a espera de saída. Valores acessíveis mantêm o resultado final. Visual aprovado preservado; sem migração ou mudança nas regras das métricas.
- **289/289 testes (48 arquivos)** e typecheck/build/PWA aprovados. Chromium local: **68/68 telas/viewport em 390/1440**, motion/reduced-motion, **8/8 Mais** (320/375/667/1440, normal/Ver como), **8/8 Rex** + auto-ficha vinculada/legada. Sem erros JS/overflow nas rotas. Fullscreen, busca, scroll e foco preservados.
- APIs fictícias e bloqueio de tráfego externo não permitido; nenhum login real ou dado do Marcos acessado/alterado. Nenhum item prioritário adiado. Seletores nativos e aviso de rascunho mantêm UI do navegador; `details` tem fallback imediato em navegadores antigos. Mobile emulado, sem aparelho físico/Safari.
- **Produção confirmada antes das 12h:** publicado às **10:37 (São Paulo)**, bundle `index-Dqpo4vf6.js`, build `2026-12-12T13:37:11.302Z`. **68/68** combinações desktop/mobile + motion/reduced-motion, **8/8 Mais** e **8/8 Rex** + auto-ficha vinculada/legada. Mesma versão em todos os contextos, zero erros JS/overflow. Validação final às **10:43**; APIs simuladas, Marcos intocado.
- Evidências, capturas e limites: `docs/verification/2026-12-12-motion/README.md`. Commit seguinte apenas de documentação/evidências.

---

## 12/dez/2026 — Reteste Rex — PUBLICADO (`7d316c4`)

- “Ver animação” unificado ao visualizador fullscreen do catálogo; eliminado o player inline que gerava expansão dentro da tela do montador. Miniatura e botão cobrem a viewport; vídeo inteiro, controles alcançáveis, Fechar/Esc e retorno preservado.
- Auto-ficha legada sem `user_id` identificada por ID conhecido/e-mail da conta; excluída de indicadores, gráficos e alertas do Início, inclusive solicitações/consultorias próprias. Sem alteração de registros.
- Singular “1 exercício” corrigido no contador e modelos. Evolução mantém título/seletor durante a carga inicial.
- Pagamentos: resolvedor atual passou no reteste de rota direta e navegação desde Treinos; nenhuma alteração necessária no menu.
- Chromium local 375/1440: 8 combinações de rota/viewport + auto-ficha vinculada/legada e navegação. Capturas fullscreen revisadas. APIs fictícias; sem login real ou dados do Marcos. Mobile emulado, sem aparelho físico/Safari.
- **Produção confirmada:** bundle `index-BShoh9jU.js`, build `2026-12-12T12:10:32.075Z`. Reteste 375/1440 passou: 8/8 rotas/viewport + auto-ficha vinculada/legada e Treinos → Pagamentos. Vídeo inteiro, controles e Fechar dentro da viewport, lateral coberta, foco/busca/scroll preservados; zero erros JS/overflow nas rotas. Capturas revisadas. APIs simuladas, sem acesso a dados reais.
- **283/283 testes**, 46 arquivos, typecheck/build PWA aprovados. Evidências e resultados finais: `docs/verification/2026-12-12-reteste-rex/README.md`.

---

## 12/dez/2026 — Revisão completa Samuel + fullscreen — PUBLICADA (`d4e167c`)

- Miniaturas no catálogo/busca do montador e biblioteca abrem visualizador de tela inteira, com play/pause, velocidade, orientações responsivas, Fechar/Esc e fullscreen nativo opcional. Busca, filtros, favoritos, rascunho, foco e rolagem preservados.
- Revisão personal/aluno/admin/público: erros recuperáveis em comunidade/aulas/diretório/perfil; falha de aplausos revertida; confirmação ao remover aula; lives com link/data necessários e horário local consistente; admin responsivo e zero neutro; concordância no resumo do aluno.
- **280/280 testes, 46 arquivos**, mais **43/43 focados** após o ajuste final de texto e **7/7 em Manaus**. Typecheck/build PWA e detector visual aprovados nas verificações da rodada.
- Chromium local: **68 combinações de rota/viewport 375/1440**, incluindo abas admin/ficha, vídeo real, teclado, fullscreen, preservação da busca/scroll e conclusão de treino; catálogo **2/2**, menu **8/8**, Pix personal/aluno **375/844/1440**. Sem erros JS/overflow/botões sem nome nos cenários verificados.
- Sem migração, login real, criação de conta ou dados do Marcos acessados/alterados. APIs inteiramente simuladas; mobile em Chromium, sem aparelho físico/Safari. Revisão independente sem bloqueador. Evidências e limites: `docs/verification/2026-12-12-revisao/README.md`.
- **Produção confirmada:** bundle `index-3uDD14mC.js`, build `2026-12-12T05:07:45.026Z`. **68/68** combinações desktop/mobile (personal 28, aluno+admin 22, público 18), catálogo 2/2, menu 8/8, Pix personal/aluno 375/844/1440. Vídeo/foco/fullscreen/retorno e treino concluído aprovados. Zero erros JS/overflow/botões sem nome nos cenários registrados. Relatório e seis capturas publicados no diretório de evidências acima.

---

## 12/dez/2026 — Auditoria UX Rex — PUBLICADA (`4993f39`)

- Todos os itens do pedido tratados: identidade/busca do montador, Pix e explicação da própria ficha, toast por página, auto-ficha fora do Início, evolução por aluno, CTA e privacidade, skeleton/erro, menu desktop, cadastro sem valores inventados, rascunho protegido, player/filtros, badges/calendário e landing com captura real.
- Busca e Pix **já funcionavam na sessão nova do domínio público antes desta rodada**; select antigo não reproduzido. Novo aviso de versão e headers de revalidação para abas/PWA antigos, sem recarregar rascunhos à força.
- **272/272 testes, 45 arquivos**, typecheck/build PWA e detector visual (`[]`) aprovados. E2E local desktop/mobile: auditoria 375/1440, menu 320/375/667/1440 (normal/Ver como), Pix 375/844/1440 personal/aluno; revisão das capturas, zero erros JS/overflow.
- Migração **031 aplicada**: frequência semanal aceita NULL e não tem default. Somente metadados; nenhum backfill, nenhuma alteração/leitura de dados do Marcos.
- Evidências, checklist e limites em `docs/verification/2026-12-12-auditoria/README.md`. E2E com backend simulado; mobile em Chromium, sem aparelho físico/Safari. **Produção aprovada:** auditoria 375/1440, busca/reordenação/salvar 375/1440, menu 8 cenários e Pix personal/aluno 375/844/1440. Bundle público `index-D5R6xAny.js`, versão `2026-12-12T04:43:28.322Z`. Zero erros JS/overflow; captura da landing carregada e CTA consistente. Evidências desktop/mobile no diretório acima. Sem login ou escrita autenticada no backend real.

---

## 12/dez/2026 — Item 3 (Samuel): menu Mais do personal — PUBLICADO (`b921421`)

- Banner de teste no fluxo, menu com altura delimitada e rolagem interna clara; todos os itens alcançáveis, rótulos sem corte, grupos preservados, alvos >=44px e layout de uma coluna em 320px.
- Saída única: “Voltar ao admin” no modo Ver como (sem deslogar); “Sair da conta” normal. Removida saída duplicada do cabeçalho. Esc fecha o menu.
- 263/263 testes; regressão adicional de menu/retorno/Esc e 35/35 focados. Typecheck/build PWA aprovados; detector visual sem alertas.
- E2E Chromium local e produção: 8/8 cenários em cada ambiente (320×568, 375×667, 667×375 e 1440×900; normal/Ver como). Toque sintetizado, todos os links >=44px e sem obstrução, navegação, logout e retorno ao admin aprovados; zero erros JS/overflow. Bundle público `index-B56J0rEE.js`, igual ao local; deploy Cloudflare confirmado. Evidências em `docs/verification/2026-12-12-menu/README.md`.
- Backend simulado, sem login real, sem acesso/alteração de dados do Marcos. Sem migração. Limite: viewports e toque sintetizado, sem aparelho físico/Safari.

---

## 12/dez/2026 — Item 2 (Samuel): busca do catálogo — CONCLUÍDO

- Montador com busca instantânea sem acento/caixa, palavras em qualquer ordem e sinônimos comuns; filtros visíveis em chips por músculo/equipamento, agrupamento muscular e favoritos/recentes no topo. Preferências por conta no aparelho, sem migração.
- Miniaturas reais dos 44 vídeos existentes; prévia ao passar/tocar, uma por vez, pausa fora do viewport. Mobile em cartões horizontais e desktop em grade; lotes de 12 para evitar lista enorme. Uploads próprios preservados.
- Adicionar com um toque mantém busca/filtros, confirma com animação e atualiza contador sempre visível (portal fora do contêiner animado). Salvar continua explícito; IDs únicos para adições rápidas.
- Reordenar pela alça no desktop e touch, com setas acessíveis; IDs/carga/séries preservados. Vazio oferece sugestões que limpam filtros conflitantes. Movimento reduzido respeitado.
- **263/263 testes**, typecheck/build PWA aprovados; após ajustes finais, **16/16 testes focados** repetidos. Chromium **375 e 1440 px**: vídeo real reproduzindo, busca, filtros, favorito persistido, adicionar, arrastar por mouse/toque, setas, salvar ordem, contador visível, sem overflow/erros JS. Backend integralmente simulado; detector visual sem alertas.
- Evidências e limites: `docs/verification/2026-12-12-busca/README.md`. Sem acesso/escrita em dados do Marcos; nenhuma migração ou conta real de QA. Favoritos/recentes não sincronizam entre aparelhos. Teste mobile em viewport Chromium, não aparelho físico.

---

## 12/dez/2026 — Pagamentos / Pix — PUBLICADO (`f701c8f`)

- Configuração Pix sempre disponível para personal, mesmo sem alunos: cadastrar/editar chave e nome do recebedor. Salva no perfil; novas cobranças recebem a chave configurada.
- Aluno: QR Code local e Pix copia e cola BR Code/EMV com valor da mensalidade e CRC16; copiar chave preservado. Sem baixa automática: personal confirma depois de “Já paguei”.
- Totais recebido/pendente/inadimplente mantidos no topo; recebido no mês pela data da confirmação em São Paulo.
- Migração **030 aplicada**, aditiva, sem backfill. RPC restrita às cobranças do próprio usuário/admin. Teste SQL com rollback: salvar sem alunos, aluno lê, edição de perfil alheio negada, chave legada preservada, outro personal/anon sem acesso; resíduos=0.
- **255/255 testes**, typecheck/build PWA aprovados. Chromium 375/844/1440 px: salvar/recarregar, QR/valor/cópia, sem erros JS/overflow, backend integralmente simulado. Detector visual sem alertas.
- **Produção confirmada:** bundle `index-BI9JuH6u.js` (igual ao build local), HTTP 200 e login abre. Fluxos personal/aluno repetidos no domínio publicado em 375/844/1440 px com backend simulado: aprovados. SQL real validado com rollback; não houve login real ou transferência bancária.
- Dados do Marcos não acessados nem alterados. Nenhuma transferência real ou conta persistente de QA. Evidências e referência BR Code: `docs/verification/2026-12-12-pix/README.md`.

---

## Continuidade Codex — 12/dez/2026 — Item 3: recursos de acompanhamento — PUBLICADO (`71b6dff`)

- Treino alternativo: personal adiciona a partir da divisão atual, edita e salva; aluno alterna um toque antes de começar. IDs/histórico do treino principal preservados; alternativas copiam exercícios com novos IDs. Nome visível "Alternativo A". Remover a última divisão principal bloqueado.
- Frequência: calendário mensal navegável na ficha/Evolução, dias únicos com exercício concluído; "Treinou X dias este mês". Cargas: gráfico por exercício, máximo executado por dia, registros acessíveis em lista.
- Início: ativos/inativos e retenção de treino (coorte que treinou no mês anterior e retornou no atual; sem coorte não inventa percentual). Cadastro de 2 campos e menus mantidos.
- Feedbacks no Início, recolhidos: badge não lidos, agrupamento aluno/dia, intensidade, comentários e duração quando registrados; responder/resolver/reabrir. Alteração no feedback reabre como não lido. Respostas aparecem no treino do aluno, persistidas no banco.
- WhatsApp: ação direta na lista e ficha; plano Presencial/Online continua visível, também em selo na ficha. Sem inferir modalidade não informada.
- Migração **029 aplicada**, aditiva, sem backfill de alunos. RPC mantém autorização/paywall; tabela de respostas só leitura via RLS, escrita por RPC validada. Teste real em transação desfeita, 2x idempotente, confirma isolamento e preservação do histórico.
- Validação: **246/246 testes**, typecheck/build PWA; Chromium com API simulada nos fluxos personal/aluno, mobile/desktop, zero erros JS/overflow; detector visual sem alertas. Evidências e limites em `docs/verification/2026-12-12/README.md`.
- **Deploy confirmado:** bundle público `index-E3EoHx5R.js` contém navbar, vídeos, alternativas, calendário e feedbacks; login abre sem autenticar. Schema 029 confirmado com RLS ativo e sem UPDATE direto para authenticated; resíduo de fixtures SQL = 0.
- **Limite operacional:** revisão automática rejeitou E2E com criação/exclusão de contas no backend real; autorização explícita solicitada. Não executado, nenhuma conta criada. Não afirmar E2E autenticado em produção. Banco validado com rollback; Marcos não acessado nem alterado.
- Itens anteriores enviados: **1 `cc5eeb5`; 2 `15d40c1`**. Vídeos confirmados em produção: **44/44 HTTP 200 pelo Chromium**; Python recebe bloqueio Cloudflare 1010.

---

## Continuidade Codex — Item 2: vídeos reais

44/44 MP4 aprovados + posters em `public/exercise-videos/v1/`, distribuídos pelo Cloudflare Pages (alternativa ao Storage; decisão em `VIDEOS-CATALOGO.md`). Catálogo video, resolução dos registros antigos em leitura sem tocar no banco; uploads próprios preservados; GIF/WebP anterior como fallback. Biblioteca com posters lazy; player sob demanda em viewport, mudo/loop, Lento/Normal, pausa fora da tela, preload reduzido em rede lenta.

Validação: 237/237 testes, typecheck + build PWA. Chromium local validou biblioteca e treino aluno (Começar), vídeo real 540×960 e velocidades, zero erros JS. Item 1 enviado ao main: `cc5eeb5`. Nenhum dado do Marcos alterado.

---

## Continuidade Codex — 11/dez/2026 — Item 1: navbar mobile

Base preservada: `602e53d` / `e8ed032`. Barra compartilhada personal/aluno recolhe rótulos ao descer, expande ao subir ou após 700 ms parado; ignora pequenas oscilações, restaura ao trocar rota e mantém aberta com menu. Ícone ativo confirma toque/seleção em 200 ms; reduced-motion desliga animações. Área segura preservada e alvos >=44px (medidos no Chromium: barra 59,5 → 45 px).

Validação: 233/233 testes, typecheck + build PWA, detector visual sem alertas; Chromium local com API simulada, personal e aluno, rolagem/pausa/Mais/reduced-motion, zero erros JS. Nenhuma escrita em produção, nenhum dado do Marcos acessado ou alterado. Próximos: item 2 vídeos; depois item 3 recursos MFIT.

---

## RODADA 12/dez/2026 — Correções pós-prints do redesign (revisão do Rex) — CONCLUÍDA

Commit `602e53d`. Sem migração. 14 itens:
1. Admin: decimais pt-BR (0,5), concordância (1 ativo / 2 ativos), sem termos internos (student_payments, RLS, SQL Editor) na tela.
2. Lateral: nome do personal em até 2 linhas, sem cortar.
3. Início: barra de valor 0 vira linha de base; semana zerada mostra "Ainda sem treinos nesta semana…"; cartões vazios compactos.
4. Alunos/ficha: sem "0 anos" (data ausente ou implausível = "Nascimento não informado", regra em `formatAgeSex`); plano sem redundância ("Presencial 3x/semana" ou "Plano · 3x por semana"); abas sem barra cinza (`scrollbar-none` no `Tabs`).
5. Novo aluno: asterisco nos obrigatórios + legenda; "Detalhes (opcional)" com chevron e "toque para abrir".
6. Ficha: "Editar treino" dentro do cartão. Causa da ficha "sumindo": erro de leitura virava "sem ficha" e carga antiga podia sobrescrever a nova → sequência de carga, skeleton e erro com "Tentar de novo" (teste em produção: 3 aberturas seguidas, ficha sempre presente).
7. Modelos: "N treinos · M exercícios" (o "(0)" era o botão de modelos salvos, agora "Meus modelos salvos (N)"); cartões alinhados.
8. Biblioteca: duplicação vinha do escopo (Ver como do admin e conta dupla aluna de outro personal veem catálogos de outros) → `listExercises` filtra pelo escopo + deduplicação na tela; chips roláveis sem barra, com degradê indicando rolagem.
9. Um só item ativo por rota (`resolveActiveNav` na lateral, Mais e barra inferior); medalhas com ícones coloridos (desbloqueada ciano, bloqueada cinza legível).
10. Estados vazios sem palavra órfã (`text-balance`/`text-pretty` no `EmptyState`).
11. Pagamentos: falha nas cobranças não esconde mais os alunos (`Promise.allSettled`); "Nenhuma cobrança ainda — lance a primeira mensalidade"; R$ 0,00 em Inadimplentes sem vermelho.
12. Menu Mais com rolagem interna e "Sair da conta" fixo e visível; lateral desktop com rodapé fixo.
13. Login: mostrar/ocultar senha (login, cadastro, convite, redefinir, assinar); login desktop centralizado.
14. Transição entre telas sem piscar em branco (`foc-enter` parte de opacidade 0,65, 140 ms).

Testes: Vitest 230/230, lint, build; E2E em produção com conta fictícia (mostrar senha, Mais com Sair visível, biblioteca 44 sem duplicata, pagamentos com aluno, ficha estável em 3 aberturas, sem "0 anos", 1 item ativo na lateral, 0 erros JS); contas apagadas, resíduo zero; Marcos intacto.

---

## RODADA 11-12/dez/2026 — Redesign claro premium — CONCLUÍDA (aguardando aprovação visual do Samuel)

Pedido: `REDESIGN-CLARO-PREMIUM-SPEC.md` (nível MFIT Personal ou melhor; reforço: um sistema visual só, estados desenhados, biblioteca como diferencial). Commits `039aba2`, `489355f` (+ ajuste de plural). Sem migração.

- **Sistema visual único:** tokens em `src/index.css` (@theme: cores neutras/ciano/semânticas, raios `control/card/sheet`, sombras `card/card-hover/raised/focus`, tipografia Inter 400–800, movimento) e componentes em `src/components/ui.tsx` com estados (hover, foco, desabilitado, carregando, vazio, erro): `Button`/`buttonClass` (links com cara de botão usam a mesma função), `IconButton`, `Chip`, `Tabs`, `Avatar`, `SelectInput`, `TextArea`, `Card`, `CardHeader`, `StatTile`, `EmptyState`, `ErrorState`, `ProgressBar`, `ProgressRing`, `WeekBars`, `Skeleton`, `PageSkeleton`. Auditoria: zero cor em hex solto nas telas (só gráficos Recharts e QR, que não leem classes).
- **Personal:** casca clara (sidebar/cabeçalho claros, avatar); barra inferior Início/Alunos/Treinos/Mais (Consultorias no Mais, seção Agenda); Início com anel do dia (treinaram/ativos), barras da semana da turma, "Novo aluno" em destaque e "Precisa de atenção" com ação direta (WhatsApp para quem sumiu há 7+ dias, cobrar mensalidade, responder consultoria, ver quem treinou) — só dados reais.
- **Aluno:** treino com selo de sequência, progresso por séries, mídia grande com selos (séries, descanso), última carga vs hoje, séries como cartões tocáveis com "Marcar feita", "Concluir treino" fixo.
- **Biblioteca de exercícios:** grade com miniatura da mídia real (vídeo = 1º quadro; GIF/WebP; sem mídia = placeholder com o grupo), busca, filtros por grupo e equipamento, player grande em painel (Esc/clique fora, foco preso, Lento/Normal, tela cheia). Pronta para MP4.
- **Demais telas** (alunos, ficha, construtor, avaliações, pagamentos, consultorias, evolução, comunidade, treino em casa, perfil público, assinatura, landing, login, cadastro, convite, onboarding, paywall, admin) no mesmo sistema; login/cadastro no celular com formulário primeiro.
- **Prints antes/depois:** https://claude.ai/artifact/Hvk3qATN3qK6erJpRbQ8An (privado; compartilhar pelo menu Share).
- **Testes:** Vitest 214/214, lint, build; E2E em produção com contas fictícias (personal cortesia + aluno pelo convite + aluno gerenciado), 0 erros JS; contas apagadas, resíduo zero; ficha do Marcos intacta.
- **Pendências do Samuel:** (1) o rascunho `~/workspace/foc-forma-ui-rascunho-v3.png` e o "novo lote de 44 vídeos reais" NÃO estão neste servidor nem no Supabase (hoje: 14 mídias próprias GIF/WebP; 30 exercícios aparecem com placeholder). Enviar os vídeos (ou o caminho) para subir ao Storage e ligar no catálogo. (2) Remover exercício / trocar vídeo de exercício existente não existe no dataService (só criar com upload) — definir se entra. (3) Decisão do convite sem e-mail (pendente da rodada anterior).

---

## RODADA 11/dez/2026 (noite) — UX pós-simplificação + polimento de UI — CONCLUÍDA

Pedidos: `UX-POS-SIMPLIFICACAO-SPEC.md` e `UI-POLIMENTO-SPEC.md` (Samuel). Commits `3b50226` (UX), `1248004` e `535e3a1` (UI). Sem migração.

- **Bug 1 (configuração inicial reaparecia após "Pular"):** causa — o pular ficava só no estado da tela e a gravação no perfil falhava calada quando bloqueada (modo "Ver como" é somente leitura; sem rede). A chave `foc_trainer_onboarding_done_<id>` era gravada no aparelho mas nunca lida. Agora o Início lê essa marca por usuário e o perfil continua sendo gravado quando possível (teste em produção: pular, sair, voltar e recarregar sem reaparecer; perfil gravado).
- **UX:** botão "Novo aluno"; Alunos vazio só com primeiro uso (sem busca/filtros/abas); "sem resultado" só quando há alunos; padrões de objetivo/plano/frequência marcados "Padrão sugerido"; placeholders "Ex.:" claros; Cancelar/Salvar fixos no rodapé; Treinos sem aluno mostra os 3 modelos prontos com "Cadastrar aluno para usar" (sem "Salvar ficha" desabilitado); menu "Mais" em seções (Meu negócio, Conteúdo, Meu treino, Conta).
- **UI:** primitivas em `src/components/ui.tsx` (Card, CardHeader, StatTile, EmptyState, ProgressBar, Skeleton, PageSkeleton) + CSS `foc-enter`/`foc-pop`/`foc-skeleton` (respeitam reduced-motion). Início com saudação, 3 números do dia e cartão Novo aluno; cartões com ícones, avatares de iniciais e vazios acolhedores; ficha do aluno com abas de indicador ciano; treino do aluno com cartão de progresso (X de Y séries), séries em pílulas de 48px com confirmação breve e "Treino concluído" com números; barra inferior com pílula ativa; skeleton no carregamento.
- **Prints antes/depois para aprovação:** https://claude.ai/artifact/2Tt1K7FjwAGU341rgYmhsx (privado; o Samuel abre com a conta dona do artefato ou compartilha pelo menu Share).
- **Testes:** Vitest 204/204, lint, build; E2E em produção com contas fictícias (personal cortesia + aluno pelo convite), 0 erros JS; contas apagadas, resíduo zero; ficha do Marcos intacta.

---

## RODADA 11/dez/2026 (noite) — Simplificação Fase 1 + Fase 2 — CONCLUÍDA

Pedido: `SIMPLIFICACAO-SPEC.md` (Samuel; feedback do Marcos: "simples igual MFIT"). Commits `1f71085`, `f764e05` (Fase 1) e `553e1f3` (Fase 2). Migração `028_aluno_email_opcional.sql` aplicada. Nada removido: recurso avançado recolhido em "Mais" / "Detalhes" / "Ver tudo" / "Mais opções".

- **Fase 1:** cadastro de aluno com nome + WhatsApp (e-mail e o resto em "Detalhes (opcional)", padrões lembrados; depois "Montar treino agora" / "Enviar convite"); aluno sem e-mail recebe link de convite e informa o e-mail ao aceitar (toque explícito "Aceitar convite de <personal>"); menus personal Início/Alunos/Treinos/Consultoria/Mais e aluno Treino/Evolução/Consultoria/Mais; Início do personal = hoje (consultorias, treinou/não treinou, mensalidades, + Aluno; resto em "Ver tudo"); onboarding do aluno em 1 tela (nascimento/sexo, objetivo em botões, PAR-Q em 1 pergunta, LGPD; experiência/turno/local opcionais e vazios); treino do aluno com "Começar", um exercício por vez, série em 1 toque e "Concluir treino" gravando tudo (parcial também); player maior com tela cheia e Lento/Normal para vídeo.
- **Fase 2:** ficha do aluno `/app/personal/alunos/:id` com abas Treino/Avaliação/Evolução/Pagamentos/Consultoria; "Editar dados" (e-mail só enquanto o aluno não tem conta; adicionar e-mail libera convite por e-mail; nascimento/sexo só leitura); construtor com 3 modelos prontos (iniciante, hipertrofia, emagrecimento) em 1 toque, "Copiar ficha de outro aluno", exercício novo com 3 x 10-12 / 60 s.
- **Testes:** Vitest 197/197, lint, build; 028 em transação desfeita (6/6); E2E em produção com contas fictícias (personal cortesia + aluno pelo convite sem e-mail): cadastro 2 campos, aceite explícito, onboarding 1 tela, Começar → séries → Concluir (1 completo + 1 parcial gravados), Início mostrando "Treinou hoje (1)", ficha com abas, editar plano/e-mail, modelo Hipertrofia salvo (A 5, B 5, C 6 exercícios), cópia de ficha; 0 erros JS. Contas apagadas, resíduo zero; ficha do Marcos intacta.
- **Decisão pendente do Samuel:** convite sem e-mail funciona como link secreto (aleatório, uso único, 30 dias, aceite explícito, e-mail de quem aceitou fica na ficha e no log). Se quiser mais proteção: validade menor (ex.: 72 h) ou aprovação do personal após o aceite.

---

## RODADA 11/dez/2026 — Nascimento "Não sei" no cadastro de aluno — CONCLUÍDA

Pedido: `NASCIMENTO-NAO-SEI-SPEC.md` (Samuel). Sem migração e sem correção de dados.

- **Cadastro de aluno (Alunos > Novo aluno):** escolha explícita "Não sei — o aluno informa ao entrar" (padrão) / "Informar data". Em "Não sei" o campo de data fica desabilitado e limpo e grava vazio (null). Sexo continua "Não informado (o aluno preenche)" por padrão. Vale também para o auto-cadastro da conta dupla.
- **Validação (tela + `dataService.createStudent` + onboarding do aluno + "Complete seus dados" + `updateMyBasicData`/`completeStudentOnboarding`):** barra nascimento hoje, no futuro, inexistente ou com idade fora de 5–100 anos ("Confira a data de nascimento... Se não souber, marque \"Não sei\"."). Regra única em `src/domain/birthDate.ts` (`isPlausibleBirthDate`, `ageInYears`).
- **Idade exibida = idade real** (`formatAgeSex` usa `ageInYears`; ex.: "0 anos", "7 anos"); o limite 12–100 ficou só em `calculateAge`, usado nas fórmulas da avaliação. A avaliação trata data implausível como não informada (não calcula composição com idade mascarada).
- **Marcos:** ficha `d830e262-…` NÃO alterada (continua 11/12/2026). Ao entrar em modo aluno, o onboarding mostra a data e não deixa avançar até ele corrigir; o painel dele passa a mostrar "0 anos" em vez de "12 anos".
- **Testes:** Vitest 171/171 (novos: `domain/birthDate.test.ts`, `nascimento.flow.test.tsx`, casos em `services/contaDupla.service.test.ts`), lint, build.

---

## RODADA 11/dez/2026 — Conta dupla (personal também é aluno) — CONCLUÍDA

Pedido: `CONTA-DUPLA-SPEC.md` (aprovado pelo Samuel). Commit `b72f523` + docs; migração `027_conta_dupla.sql` aplicada em produção.

- **Como funciona:** o personal cadastra o próprio e-mail em Alunos > Novo aluno e a ficha já nasce ativa e vinculada a ele (sem convite, sem e-mail). Ao entrar, uma conta dupla vê "Como você quer entrar?" (Entrar como Personal / Entrar como Aluno); o modo fica lembrado no aparelho e troca pelo menu ("Entrar como Aluno" / "Entrar como Personal"), sem deslogar. `profiles.role` continua `personal`; o modo aluno é só tela, o RLS segue como barreira.
- **Própria ficha:** sem cobrança (Pagamentos some do menu do aluno; a ficha não aparece na lista de cobrança; banco recusa `AUTO_COBRANCA`) e sem consultoria consigo (`CONSULTORIA_CONSIGO`). Treino, check-in, avaliação e evolução funcionam normal. Onboarding de aluno (LGPD, nascimento e sexo informados por ele) aparece na 1ª entrada em modo aluno.
- **Também:** personal pode aceitar convite de outro personal feito para o próprio e-mail (vira aluno dele) e pedir consultoria como aluno.
- **Marcos:** ficha `d830e262-…` ativada e vinculada pela 027 (nada apagado). Nascimento na ficha está 11/12/2026 (digitado no cadastro) e sexo vazio — ele confere/corrige no onboarding de aluno.
- **Testes:** Vitest 162/162, lint, build; teste de banco em transação desfeita (10 casos) em produção; teste ponta a ponta em produção com conta fictícia (`aiucmt.kiaaivmtq+dual-teste@gmail.com`, cortesia, CPF fictício por dígito): auto-vínculo, convite de terceiro pendente, escolha de modo, onboarding de aluno, treino + check-in, sem Pagamentos/consultoria consigo, troca pelo menu, modo lembrado, cobrança sem a própria ficha, 0 erros JS. Conta apagada, resíduo zero.

---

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
