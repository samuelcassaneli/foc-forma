# Fullscreen direto — 12/dez/2026

## Correção

O clique montava o painel grande sem solicitar fullscreen; somente o ícone fazia a chamada. O diálogo compartilhado agora chama `requestFullscreen()` no layout effect de montagem, antes de esperar animação ou carregamento do vídeo. Ref impede chamada duplicada em StrictMode. Recusa assíncrona, exceção e ausência da API preservam a prévia grande. Fullscreen aplicado ao diálogo para manter controles e orientações.

Referência: [MDN requestFullscreen](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen) — ativação transitória do usuário, rejeição e evento fullscreenchange.

## Verificação

- Regressão unitária RED: primeiro clique esperava uma chamada; recebeu zero. GREEN: 4/4, incluindo StrictMode/reabertura, API ausente, promise recusada e exceção síncrona.
- Suíte completa: `npm test -- --maxWorkers=2`, 313/313, 54 arquivos. Build TypeScript/Vite/PWA aprovado; aviso preexistente de bundle >500 kB. Avisos preexistentes jsdom/act na suíte.
- Reteste Rex ampliado: biblioteca e montador, em 375/1440, exigindo `document.fullscreenElement === document.querySelector('[role=dialog]')` imediatamente após abrir, antes de qualquer clique no ícone de expandir. Verifica vídeo contain/limites, foco, pausa/play, velocidade, cadência, toggle fullscreen, Fechar/Esc, busca e scroll preservados.
- Modos de fallback: `FOC_FULLSCREEN_MODE=unsupported` e `rejected`; padrão `native`. `FOC_REVIEW_URL` seleciona local/produção e `FOC_REVIEW_OUT` guarda evidências.
- Todos os testes de navegador usam sessão e APIs fictícias; nenhum dado real do Marcos consultado ou alterado. Nenhuma migração ou envio real. Mobile emulado no Chromium, sem Safari/aparelho físico.

- Local: nativo 10/10, sem suporte 10/10, recusa 10/10. Motion 28/28, envio de avaliação 375/1440 aprovados. Relatórios JSON anexos. Capturas nativas desktop/mobile revisadas.

## Publicação

- Commit `38547e4` publicado em main. Build público `2026-12-12T14:16:29.168Z`, bundle `index-Cmctbea8.js`, confirmado em todos os contextos com registro de versão.
- Produção: nativo **10/10**, API ausente **10/10**, recusa **10/10**, montador e biblioteca em **375/1440**. Fullscreen real confirmado pelo elemento do navegador antes de tocar no ícone; controles, vídeo inteiro e retorno preservados.
- Motion **28/28** (390/1440), incluindo movimento reduzido; envio de avaliação **375/1440** aprovado com APIs simuladas. Relatórios sem erros JS/overflow. Capturas nativas desktop/mobile revisadas.
- Testes não consultaram/alteraram dados do Marcos e não enviaram mensagens reais. Sem Safari/aparelho físico; fallback testado por API ausente/recusada no Chromium.
- Nota operacional: o comando encadeado dos três cenários fullscreen terminou com sinal 143 após o último `PASS 10 route/viewport combinations`, fechamento do navegador e gravação de todos os relatórios/builds. Os três logs mostram PASS e os 30 resultados completos foram revalidados ao arquivar. Motion e avaliação encerraram com código 0.
- Commit seguinte somente de documentação/evidências.
