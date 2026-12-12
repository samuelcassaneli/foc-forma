# Revisão Samuel — vídeos e UX, 12/dez/2026

## Escopo e decisões

Preservar o redesign claro premium, os componentes/tokens existentes e os dados reais. Nenhuma migração, login real, criação de conta ou operação no banco. Todas as APIs dos E2Es são interceptadas com fixtures fictícias; service workers bloqueados. Não houve leitura ou alteração dos dados do Marcos.

A miniatura abre um visualizador que ocupa a viewport inteira imediatamente, em vez de um painel limitado. A opção adicional de ocultar as barras do navegador usa Fullscreen API quando disponível. A origem permanece montada: busca, filtros, favoritos, paginação, rascunho, foco e rolagem continuam disponíveis ao fechar. O player comum mantém mídia própria e fallback.

## Correções

| Área | Problema | Resultado |
| --- | --- | --- |
| Montador | Miniatura só alternava prévia pequena | Clique abre o player compartilhado em tela inteira; hover continua opcional no desktop |
| Biblioteca/player | Painel limitado e expansão aninhada | Viewport inteira; vídeo contido; play/pause, velocidade, fechar e Esc; fullscreen nativo opcional com fechar acessível |
| Acessibilidade do player | Fundo ainda interativo; foco podia rolar a origem; cadência anunciava a cada segundo | Fundo inert, foco preso aos controles visíveis e devolvido sem rolagem; cadência sem anúncios repetitivos |
| Orientações | Vídeo e texto disputavam espaço móvel | Orientações alternáveis no celular, coluna lateral no desktop; coluna omitida quando não há conteúdo |
| Comunidade | Carregamento sem estado visual e falha confundida com vazio | Skeleton e erro persistente com tentar novamente; rótulo do texto, alvos de toque consistentes |
| Comunidade | Aplauso aparentava salvar mesmo com falha | Reverte contador, informa erro e bloqueia repetição durante o envio; desafio não aceita encerramento passado no formulário |
| Treino em casa | Carregamento/erro sem recuperação e filtro vazio genérico | Skeleton, tentar novamente e vazio específico para lives/aulas |
| Lives | Data local combinada com hora extraída do ISO UTC | Formatação local compartilhada com consultorias, consistente com datetime-local; teste também em Manaus |
| Aulas | Live sem link/data; exclusão imediata | Link/data obrigatórios para live (roteiro gravado em texto preservado); confirmação antes de remover |
| Descoberta/perfil público | Rede indisponível apresentada como nenhum personal/perfil inexistente | Erro distinto com recuperação; rejeição do perfil tratada sem erro JS não capturado |
| Aluno | Resumo e avisos mostravam “1 séries”/“1 exercícios” | Concordância no progresso, conclusão e confirmação do treino |
| Admin | Badge espremia título no celular; zero em atraso vermelho | Cabeçalho quebra por grupos; valor zero neutro |

## Matriz de revisão

- Personal: Início, alunos, ficha e cinco abas, montador, biblioteca, avaliações, evolução, pagamentos, comunidade, aulas/lives, consultorias, assinatura, perfil público e senha.
- Aluno: treino, avaliações, evolução, pagamentos, comunidade, aulas/lives, consultorias, privacidade e senha. Onboarding coberto pela suíte integrada; treino iniciado e concluído no navegador com dados simulados.
- Admin: painel, abas Financeiro/Usuários/Logs, senha; menu e Ver como na regressão específica.
- Público: landing, assinatura, entrada, cadastro, redefinição inválida (aguardando validação terminar), diretório, perfil válido/inexistente e convite inválido. Convite válido, onboarding, autenticação, consultoria, avaliações/PDF, pagamentos e conta dupla cobertos pelos testes integrados existentes.
- Interações no navegador: miniatura, reprodução real MP4, pausa/retomada, fullscreen nativo, fechamento por botão/Esc, retorno ao filtro e scroll; adicionar, favoritar, reordenar e salvar; menus, retorno admin/logout; Pix e QR.

## Evidências e limites

Validação local e produção concluídas; ver resultados abaixo. A inspeção usa Chromium em viewports desktop/mobile e toque sintetizado, não aparelho físico nem Safari. Não equivale a E2E autenticado no backend real, entrega de push/e-mail ou pagamento real. Não foi repetida toda combinação possível de dados, permissões e falhas externas. O build mantém o aviso preexistente de bundle grande.

O revisor independente encontrou a divergência de fuso na primeira implementação; corrigida e revisão complementar sem bloqueador concreto. O detector Impeccable retornou `[]` nos arquivos alterados. O contexto antigo de PRODUCT.md não foi reescrito: as decisões recentes de CLAUDE.md e o código do redesign prevalecem.

## Testes automatizados

- `npm test -- --maxWorkers=2`: **280/280**, 46 arquivos. A execução inicial concorrente com build teve timeout de 5s no teste de aplicar modelo; a execução final completa passou (esse teste: 1977ms). Os novos testes foram observados falhando antes das correções.
- `TZ=America/Manaus npx vitest run src/reviewUx.test.tsx`: **7/7**, incluindo criação/exibição do horário local da live e recuperação de falhas.
- `npm run build`: TypeScript e Vite/PWA aprovados. `git diff --check`: sem problemas.
- Avisos preexistentes de jsdom (`window.scrollTo`) e tamanho do bundle não representam testes falhos; não foram escondidos como “zero logs”.

## Navegador local — aprovado

- `scripts/e2e-review-all.py`: **68/68** combinações, 375×900 e 1440×900; relatório em [local-report.json](local-report.json). Inspeção das capturas de todas as áreas; player, conclusão do aluno e cabeçalho admin revisados em tamanho maior.
- `scripts/e2e-catalog-search.py`: **2/2**, vídeo real, busca, filtros/favoritos, adição, arrastar/setas e salvar.
- `scripts/e2e-more-menu.py`: **8/8**, 320×568, 375×667, 667×375 e 1440×900, normal e Ver como.
- `scripts/e2e-payments-pix.py`: **personal e aluno**, 375/844/1440, configuração/QR/cópia.
- **43/43 testes focados** repetidos após a concordância final do resumo do aluno.

## Produção — publicada e validada após `d4e167c`

- Domínio: https://focforma.focsmart.com.br. Bundle **`index-3uDD14mC.js`**, build **`2026-12-12T05:07:45.026Z`**; HTTP 200 e marcadores das mudanças conferidos no JavaScript publicado ([release.json](release.json)).
- **68/68 combinações** de rota/viewport, em lotes concluídos com exit 0: personal 28, aluno+admin 22, público 18. [Relatório de produção](production-report.json). Uma sessão longa anterior recebeu SIGTERM do ambiente; os lotes finais substituem o resultado parcial.
- Catálogo **375/1440 aprovado** (mídia, filtro, favorito, adicionar, arrastar/setas, salvar); menu **8/8**; Pix **personal/aluno em 375/844/1440**. Todos no domínio publicado, com APIs simuladas.
- Player com vídeo real, teclado/foco visível, play/pause, orientações, fullscreen nativo, Fechar/Esc, busca e scroll preservados. Aluno iniciou, marcou série e concluiu treino nos dois tamanhos. Abas de admin/ficha e páginas públicas válidas/inválidas percorridas. **Zero erros JS, overflow horizontal ou botões sem nome nos cenários registrados.**
- Capturas inspecionadas: [vídeo mobile](producao-video-mobile.webp), [vídeo desktop](producao-video-desktop.webp), [treino concluído](producao-aluno-mobile.webp), [admin mobile](producao-admin-mobile.webp), [landing desktop](producao-landing-desktop.webp), [perfil público](producao-perfil-mobile.webp).
- Nenhuma chamada autenticada ou escrita no backend real. Os limites de aparelho físico, Safari e serviços externos descritos acima permanecem.
