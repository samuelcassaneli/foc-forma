# Polimento de motion — 12/dez/2026

## Implementação

- Tokens únicos em `src/index.css`: toque 100 ms, saída 140 ms, entrada 180 ms, expansão 220 ms, indicadores 300 ms, stagger 24 ms (limitado a 96 ms). Easing `--ease-out-soft`. A leitura JavaScript aceita `ms` e `s`, inclusive a conversão feita pelo minificador do build.
- `Motion.tsx`: presença com saída, bloqueio de interação no conteúdo que está fechando, reabertura sem temporizador antigo desmontar o painel, expansão de altura, presença para portais e números com valor final acessível a leitores de tela.
- Três pontinhos: portal no body, posição limitada à viewport e abertura para cima quando necessário; origem junto ao acionador; fechamento por escolha, clique fora, Esc e Tab; setas/Home/End; foco restaurado; itens com pelo menos 44 px. Menu Mais mobile com entrada/saída e desktop com expansão de altura.
- Diálogos: vídeo fullscreen e confirmações administrativas com fundo/cartão animados, portal, foco contido/restaurado, fundo inerte e scroll protegido. Confirmações antes nativas para desvincular aluno, remover aula, remover divisão, excluir modelo e substituir ficha agora usam o mesmo diálogo. Cancelar não executa a ação; confirmar aguarda a saída antes de prosseguir.
- Expansões: novo aluno/detalhes opcionais, QR de convite, edição da ficha, upload do catálogo, modelos de treino, pagamentos, avaliações, feedbacks, detalhes/compartilhamento/avaliação do treino do aluno, cadência, comunidade, aulas, consultorias e formulários do perfil público; detalhe de usuário no admin. Todos os `details` nativos recebem animação de altura em navegadores compatíveis, com alvos de 44 px.
- Toasts entram/saem deslizando, inclusive expiração e limpeza ao navegar. Timer limpo na desmontagem.
- Rotas, abas da ficha/alunos/admin/consultorias e passos do onboarding com transição breve. Listas de alunos, catálogo/biblioteca, cobranças e consultorias com entrada escalonada curta.
- Botões/links/cartões com feedback de pressão; barras, anel e números do Início com entrada/preenchimento. Gráficos administrativos sem animação longa independente do sistema.
- `prefers-reduced-motion`: desliga CSS, contagem e espera de saída. Nada muda em serviços de dados, métricas, migrações ou registros.

## Método

- `npm test -- --maxWorkers=2` e `npm run build` (inclui typecheck e PWA).
- `scripts/e2e-review-all.py`: Chromium 390×900 com toque e 1440×900; 68 combinações de rota/viewport, abas da ficha/admin, player e treino do aluno. Cenários extras de motion: saída ainda montada/inativa, reabertura, teclado, clique fora, limites da viewport, alvos, toast, confirmação cancelada sem escrita, formulário/detalhes e preferência de movimento reduzido.
- O script intercepta todo Supabase com fixtures fictícias e bloqueia outros acessos, permitindo na rede apenas GET de assets públicos do site/fontes. Service workers bloqueados. Sem login real ou acesso a dados do Marcos.
- `scripts/e2e-reteste-rex.py`: regressões do vídeo fullscreen e da própria ficha vinculada/legada excluída das métricas.
- `scripts/e2e-more-menu.py`: menu completo em 320×568, 375×667, 667×375 e 1440×900, normal e Ver como; toque/rolagem e alvos alcançáveis.

## Limites deliberados

- Seletores nativos de opção/data e o aviso de saída com rascunho continuam sob controle do navegador/sistema operacional. Não foram substituídos por controles próprios para aplicar CSS.
- A animação de altura de `details` é aprimoramento progressivo (`interpolate-size`/`::details-content`); em navegadores antigos, a expansão continua funcional, mas é imediata.
- Validação mobile em Chromium emulado; sem aparelho físico ou Safari. APIs simuladas não equivalem a um teste autenticado com backend real.
- Nenhum item de prioridade adiado por prazo. Evidências e resultados da publicação serão registrados abaixo após as verificações.

## Resultados

### Local — aprovado

- **289/289 testes, 48 arquivos**, exit 0. Typecheck/build/PWA aprovados, exit 0; permanece o aviso conhecido de chunk acima de 500 kB.
- **68/68 combinações** em 390/1440 px; motion em ambos, incluindo movimento reduzido. Sem erros JS, overflow horizontal ou botões sem nome nas rotas registradas.
- **8/8 regressões Rex**, mais auto-ficha vinculada/legada e navegação Treinos → Pagamentos. Busca, foco, scroll, controles e enquadramento fullscreen preservados.
- **8/8 cenários Mais**, em quatro viewports, normal/Ver como. Links alcançáveis e alvos >=44 px.
- Capturas de menu, confirmação e formulário revisadas. Corrigidos durante a verificação: unidade `s` emitida pelo minificador e interferência de `overflow:hidden` no rodapé sticky (agora `overflow:clip`). Testes E2E aguardam a saída antes da próxima interação.
### Produção — aprovado

Código **df407de**, commit e push para main concluídos. Publicação confirmada às **10:37 de 12/dez/2026 (São Paulo)**, antes do prazo das 12h. Bundle **index-Dqpo4vf6.js**, CSS **index-Czd8oRO_.css**, build **2026-12-12T13:37:11.302Z**; mesma versão em todos os contextos da verificação.

- **68/68 combinações** em produção (personal 28, aluno/admin 22, público 18), incluindo abas e motion em 390/1440 px. Zero erros JS/overflow/botões sem nome nas rotas registradas.
- **8/8 Rex**, mais auto-ficha vinculada/legada e navegação. Fullscreen inteiro, controles acessíveis, vídeo real reproduzindo, busca/scroll/foco preservados.
- **8/8 Mais** em 320/375/667/1440 px, normal/Ver como. Toque/rolagem e alvos >=44 px aprovados.
- Backend completamente simulado em todas as execuções. Não houve login, leitura ou alteração de dados reais do Marcos.
- A primeira execução longa foi encerrada pelo executor (exit 143); o resultado definitivo acima foi repetido em quatro grupos, todos exit 0. Verificação final concluída às **10:43 (São Paulo)**.
- Capturas representativas de menus, confirmação, formulário, toast e fullscreen revisadas e incluídas neste diretório. Os dados das capturas são fixtures; o mock de listagem não persiste o status simulado da ação Pausar.

O commit seguinte registra somente documentação/evidências; não modifica o código validado.
