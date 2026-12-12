# Auditoria UX do Rex — 12/dez/2026

## Escopo e causas

1. **Exercício errado / busca no montador:** o HEAD recebido já usa `ExerciseCatalogSearch` na tela real. Antes de mudar o deploy, o E2E no domínio publicado passou em 375/1440 px: busca, vídeos, Supino Inclinado, reordenação e salvamento. O select antigo não foi reproduzido em sessão nova. Não atribuímos definitivamente a causa ao cache; uma aba aberta continua executando JS antigo mesmo após ativação de um novo service worker. Acrescentados versionamento público, aviso de atualização e revalidação de HTML/SW, sem recarregar trabalho não salvo. A ação adiciona diretamente o ID do cartão; o teste verifica `ex-supino-inclinado-halter` no payload. Chips, miniaturas e busca sem acento presentes na tela de montagem.
2. **Pagamentos:** Pix continua fora das condições de lista vazia. Própria ficha recebe explicação de exclusão do financeiro. Indicadores só aparecem após carga bem-sucedida; falha tem recuperação. Toast limpo na troca de página.
3. **Início:** própria ficha e seus planos, avaliações, cobranças e check-ins excluídos das métricas, inclusive atualizações em tempo real. Montar treino visível; consentimento de saúde em seção própria. Saudação já usa horário de São Paulo. Removidos contador de ativos e CTA repetidos.
4. **Evolução:** seletor de aluno visível no modo personal; prefere cliente ao abrir sem parâmetro, própria ficha identificada. Skeleton enquanto o histórico carrega; respostas de seleções antigas descartadas. Erro não vira ausência de dados.
5. **Carregamento:** skeleton/erro em alunos, montador, ficha, avaliações, evolução, pagamentos e consultorias. Ficha só revela as abas após carga; falhas dos históricos não viram zero.
6. **Navegação:** desktop mostra Consultorias, Exercícios, Avaliações, Evolução e Pagamentos diretamente. Mobile mantém três ações e Mais. Um ativo por rota e uma saída no modo de teste preservados. Nome completo sem limite artificial de linhas.
7. **Novo aluno:** objetivo, plano, frequência e próxima avaliação vazios; nascimento continua desconhecido por padrão. Removida herança do último cadastro. Frequência opcional também na edição e nas entradas por solicitação/consultoria.
8. **Montador:** salvar desabilitado sem exercícios; validação no handler; aviso para navegação SPA, Voltar/Avançar e fechamento/reload; prévia rola até a mídia. Cargas de aluno canceladas quando antigas; URL e seleção alinhadas.
9. **Biblioteca:** modal via portal fora do ancestral animado (corrige o contexto de posicionamento fixed), rolagem interna delimitada, vídeo contido e botão Pausar/Reproduzir. Filtros rotulados e equipamento pela mesma taxonomia do montador, sem variações duplicadas.
10. **Ficha:** badges nas cinco abas, Criar treino no vazio, aba derivada da URL; datas futuras com borda tracejada e rótulo próprio, sem qualificá-las como faltas.
11. **Landing e textos:** captura real do catálogo no montador, sem dados reais; CTA uniforme “Testar 7 dias grátis”. Termos de cadastro mais simples, consultorias vazias com ação de agendar/encontrar personal.

## Banco e dados

`031_student_frequency_optional.sql` aplicada: somente DROP NOT NULL e DROP DEFAULT na coluna de frequência. Schema conferido via `information_schema`: nullable YES, default null. Sem UPDATE, DELETE, backfill ou leitura de registros de alunos. Dados do Marcos não acessados nem alterados.

## Verificação

- `npm test -- --maxWorkers=2`: **272/272**, 45 arquivos; `npm run build`: typecheck + build PWA aprovados.
- Detector Impeccable nos componentes alterados: `[]`.
- `scripts/e2e-audit-ux.py`: Início sem auto-ficha, ação de montar, identidade no payload, salvar vazio, saída cancelada (link e Voltar), toast entre rotas, Pix com apenas auto-ficha, seletor de evolução, cadastro vazio, modal/play-pause, aba ativa, overflow e aviso de versão. Desktop 1440×900 e mobile 375×900.
- `scripts/e2e-catalog-search.py`: busca/chips/favoritos/vídeo/reordenação mouse e touch/salvar.
- `scripts/e2e-more-menu.py`: 320×568, 375×667, 667×375, 1440×900; normal e Ver como.
- `scripts/e2e-payments-pix.py`: configuração e QR/copia e cola em personal/aluno.
- Capturas locais em `/tmp/foc-audit-*.png`; imagem pública em `public/product/workout-builder.webp`. A captura omite a barra flutuante para mostrar o catálogo sem obstrução; apenas fixtures fictícias.

## Limites

Os E2Es interceptam **todas** as chamadas Supabase e bloqueiam service workers. Em produção, carregam os assets publicados e exercitam a UI com backend simulado; não equivalem a login/gravação autenticados no backend real. A única mudança real de backend foi a migração de schema descrita acima. Mobile = viewport/toque Chromium, sem aparelho físico ou Safari. A atualização de uma instalação antiga precisa de recarregamento para receber pela primeira vez o novo aviso; não foi alegado teste de atualização de PWA previamente instalado. O build mantém o aviso preexistente de bundle grande.

E2Es locais aprovados nos tamanhos descritos; capturas de player, ficha e landing inspecionadas. Todos os requests Supabase foram interceptados.

## Produção — confirmada após push de `4993f39`

- Bundle público: `index-D5R6xAny.js`; `/version.json`: `2026-12-12T04:43:28.322Z`. O timestamp entra no bundle, portanto o hash pode diferir do build local.
- Auditoria completa **PASS 375 e 1440 px**, incluindo landing com imagem carregada e CTAs iguais, aviso de nova versão e rascunho preservado ao cancelar Voltar.
- Menu **8/8** cenários; Pix personal/aluno **375/844/1440**; catálogo **375/1440** (vídeo, identidade do exercício, filtros/favoritos/reordenação/salvar). Zero erros JS e overflow nos cenários verificados.
- Capturas inspecionadas: [mobile](producao-mobile.png) e [desktop](producao-desktop.png). São telas do domínio publicado com dados fictícios interceptados.
- Status final: **todos os itens do pedido tratados e publicados**, respeitados os limites de autenticação/aparelho físico descritos acima.
