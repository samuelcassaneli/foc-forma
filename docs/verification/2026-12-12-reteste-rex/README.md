# Reteste Rex — 12/dez/2026

## Correções

- Montador: “Ver animação” usava uma prévia inline diferente do visualizador do catálogo. Agora ambos abrem `ExercisePlayerSheet`, via portal em `body`, cobrindo a viewport, com vídeo `object-contain`, Fechar/Esc e foco restaurado. Removida a rolagem automática para a prévia inline.
- Início: identificação da própria ficha contempla `userId`, ID conhecido na sessão e, apenas sem vínculo, e-mail normalizado da conta (compatibilidade com ficha legada). Dados relacionados são filtrados antes dos indicadores, gráficos e alertas; solicitações/consultorias próprias também excluídas. Nenhuma correção de dados no banco.
- Pagamentos: indicação ativa já usa a rota atual no código desta base. Reteste cobre URL direta e navegação desde Treinos; não foi necessária alteração no resolvedor.
- Singular no contador do montador e nos modelos: “1 exercício”.
- Evolução: título e seletor presentes durante a carga inicial; seletor desabilitado com “Carregando alunos…”. Erros preservam contexto, sem virar vazio.
- Verificação encontrou timer de toast vivo após desmontagem; limpeza dos timers adicionada.

## Método e limites

`scripts/e2e-reteste-rex.py`: Chromium 375×900 (toque habilitado) e 1440×900, Supabase interceptado com dados inteiramente fictícios. Verifica enquadramento, controles dentro da viewport, play/pause, fullscreen nativo opcional, fechamento, foco, busca/scroll preservados, menu ativo e Início apenas com auto-ficha vinculada/legada. Capturas revisadas visualmente.

Nenhum login real, leitura ou alteração de dados do Marcos. Nenhuma migração. Mobile emulado; sem aparelho físico/Safari. Resultados finais e identificação do build abaixo.

## Verificação local

- `npm test -- --maxWorkers=2`: **283/283**, 46 arquivos, exit 0. Duas falhas por timeout de 5 s na execução concorrente com build desapareceram ao limitar concorrência; não se alteraram timeouts/assertivas. Erro anterior de timer após desmontagem corrigido no ToastProvider.
- `npm run build`: typecheck e PWA aprovados. Aviso existente de bundle acima de 500 kB.
- Chromium: **8/8 combinações rota/viewport**, mais quatro cenários de Início só com auto-ficha (vinculada/legada × desktop/mobile) e duas navegações Treinos → Pagamentos. Sem erro JS/overflow/botão sem nome nas rotas registradas.
- Bundle local `index-D29WVsSD.js`, build `2026-12-12T12:07:10.902Z`. Relatório e capturas neste diretório.

## Produção

Commit de código **7d316c4**, push para main confirmado. Bundle público **index-BShoh9jU.js**, build **2026-12-12T12:10:32.075Z**, identificado em ambos os viewports.

Reteste completo aprovado: **8/8 combinações de rota/viewport**, mais auto-ficha vinculada/legada em cada largura e navegação Treinos → Pagamentos. Vídeo inteiro (`object-fit: contain`), controles/Fechar dentro da viewport, lateral coberta, play/pause e fullscreen nativo, retorno por Fechar/Esc, busca e scroll preservados. Zero erros JS, overflow horizontal ou botões sem nome nas rotas registradas. Capturas de produção revisadas visualmente e incluídas neste diretório.

Primeira tentativa recebeu o build anterior e falhou corretamente na concordância; após a troca do build público, a execução integral passou. Backend simulado em todas as verificações: não é validação autenticada com dados reais nem teste em aparelho físico.
