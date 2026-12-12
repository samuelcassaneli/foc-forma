# Envio de avaliações — 12/dez/2026

## Implementação

- Ações compartilhadas na lista/resultado após salvar e na aba Avaliação da ficha: exportar, enviar por e-mail e enviar pelo WhatsApp.
- Confirmação com e-mail visível; endereço ausente/inativo editável, validado e salvo antes do envio. Falhas preservam o formulário; mensagem distingue endereço salvo de envio falho. Trava contra duplo clique.
- Proteção existente de contas ativas mantida: personal não altera e-mail de login. O diálogo explica que a troca precisa ser feita pelo aluno. Não houve mudança nas regras de identidade.
- Edge Function `send-assessment-email`: JWT + papel personal, vínculo da avaliação E aluno ao personal; destino, conteúdo e convite buscados no banco, ignorando valores forjados. Histórico ordenado por data/criação/ID, igual ao frontend.
- Template com `emailLayout`, tabela de oito indicadores, variações sem juízo de valor (gordura em pp), recomendações escapadas, data/personal, CTA para convite pendente ou avaliações do aluno ativo.
- Anexo PDF do gerador existente, base64, até 2 MiB, assinatura/EOF validados e nome fixo no servidor. Corpo HTTP limitado durante leitura, mesmo sem Content-Length. Anexo não inclui fotos; HTML vem exclusivamente do banco. A função não registra dados de saúde, destinatário nem token em logs.
- Web Share recebe um `File` application/pdf criado sincronamente no clique. Cancelamento não baixa nem abre conversa. Sem suporte/falha: baixa PDF e tenta abrir wa.me; aviso persistente instrui anexar manualmente, com link explícito caso pop-up seja bloqueado. Sem telefone, abre seletor de conversa.
- Nenhuma migração; sem acesso/modificação aos dados de Marcos. Nenhum e-mail real enviado. Nenhuma conta de teste criada.

## Validação

- Testes de interação, compartilhamento, HTML, transporte Resend e autorização com mocks. Provedor externo sempre simulado; `example.invalid` nos novos casos.
- Chromium local 375/1440: cadastro do e-mail, confirmação, PDF base64/arquivo com bytes `%PDF-`, cancelamento, download/fallback e botões na ficha. Zero erros JS/overflow.
- Regressão Rex: 8/8 rotas/viewport, fullscreen, navegação e auto-ficha vinculada/legada preservados.
- Template renderizado em 375/1440 sem overflow, capturas inspecionadas. Não equivale a teste em Outlook/Gmail real.
- Mobile emulado no Chromium; Web Share simulado para inspecionar o File. Sem aparelho físico/Safari/WhatsApp real e sem entrega real de e-mail.
- Avisos preexistentes da suíte: jsdom `window.scrollTo` e avisos de `act`; build alerta sobre bundle >500 kB. Comandos finais e produção serão registrados abaixo.

## Backend publicado

- Deploy da função concluído: ACTIVE, versão 1, verify_jwt=true.
- Chamada sem autenticação retorna 401; nenhum envio nem consulta a alunos nessa verificação.
- `BILLING_FROM_EMAIL` confirmado por digest de configuração: **FOC Forma <nao-responda@focsmart.com.br>**. Mesmo remetente dos convites, sem expor chaves.

## Referências técnicas

- [Web Share / MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share): requer ativação do usuário, suporte a arquivos e comportamento de retorno depende do sistema.
- [Resend / Send Email](https://resend.com/docs/api-reference/emails/send-email): anexos com filename e content base64.

## Verificação final local

- `npm test -- --maxWorkers=2`: **309/309**, 53 arquivos, 106,50 s. A rodada anterior teve 308 aprovados e um timeout no teste preexistente `uxPos.test.tsx` / Pular configuração; repetição integral com menor concorrência aprovada sem alterar o teste ou o fluxo.
- `npm run build`: typecheck + Vite + PWA aprovados. Bundle `index-C9jQjA8b.js`, CSS `index-Czd8oRO_.css`; nenhum arquivo de estilos/motion alterado nesta rodada.
- `scripts/e2e-assessment-send.py`: 375/1440, também abre/cancela diálogo com movimento reduzido; relatório `local-report.json` e capturas.
- `scripts/e2e-review-all.py` (personal): **28/28**, motion/reduced-motion, zero erros JS/overflow/botões sem nome.
- `scripts/e2e-reteste-rex.py`: **8/8**, fullscreen e auto-ficha vinculada/legada.
- Runtime real da Edge Function com chave pública, sem usuário autenticado: GET 405 `metodo_nao_permitido`; POST 401 `nao_autenticado`. Código efetivamente executado, sem acesso a avaliações/alunos ou envio.

## Produção — aprovado às 11:02 (São Paulo)

- Commit de implementação **8c9e2fb**, push em main; Edge Function ACTIVE v1.
- Bundle público **index-BnHqBRd0.js**, build **2026-12-12T13:59:22.950Z**. CSS **index-Czd8oRO_.css**, idêntico ao anterior (animações preservadas).
- Domínio `https://focforma.focsmart.com.br`: envios em **375/1440**, arquivo PDF de 11.377 bytes, assinatura `%PDF-`, confirmação/salvamento de e-mail fictício, cancelamento, fallback/download/wa.me e botões na ficha aprovados.
- Motion **28/28**, inclusive movimento reduzido; Rex **8/8** + auto-ficha vinculada/legada. Zero erros JS/overflow nos relatórios. Capturas revisadas.
- Toda a validação autenticada usa sessão fictícia e interceptação de APIs. Não houve login real, leitura/escrita em alunos reais ou envio ao Resend/WhatsApp. Runtime backend validado separadamente por chamadas anônimas, que retornam 401/405.
- Commit seguinte somente de documentação/evidências da publicação.

Nota operacional: o processo da auditoria motion em produção terminou com sinal 143 depois de imprimir `PASS 28 route/viewport combinations`, fechar o navegador e gravar os relatórios completos. Os 28 resultados e as verificações de ausência de erros/overflow foram revalidados ao arquivar as evidências. Os testes de envio e Rex terminaram com código 0.
