# Pagamentos e Pix — 12/dez/2026

- Configuração permanente na tela do personal: chave e nome do recebedor, independente de alunos, cobranças ou falha no carregamento financeiro. Salva apenas `pix_key` / `pix_receiver_name` do próprio perfil; recarrega a sessão para refletir o valor ao navegar. A chave salva preenche novas cobranças.
- Aluno: QR local (sem serviço externo), BR Code estático com valor em reais, moeda 986, país BR, recebedor normalizado, cidade do perfil (ou BRASIL), txid `***`, CRC16/CCITT-FALSE; código selecionável, copiar código e copiar chave. Sem baixa automática: continua “Já paguei” + confirmação do personal.
- Chaves específicas de cobranças anteriores são preservadas. Cobrança sem chave usa a configuração do personal em leitura; nome legado usa o nome do perfil. Dados incompletos/valor inválido não geram QR. Não valida registro da chave no DICT; aluno confere recebedor e valor no banco.
- Totais anteriores no topo e “Recebido no mês” pela data `paid_at` dos pagamentos confirmados, em America/Sao_Paulo. Pagamentos sem data de confirmação não entram no indicador mensal.
- Migração 030 aditiva, sem UPDATE/backfill. RPC retorna somente dados Pix de cobranças do próprio personal, aluno vinculado ou admin; acesso anônimo revogado. Nenhum dado do Marcos lido ou alterado.

## Verificação

- Suíte final: **255/255 testes em 42 arquivos**; typecheck/build PWA aprovados. Bundle local `index-BI9JuH6u.js`.

- Testes de regressão reproduziram ausência de configuração/QR antes da correção. Casos: salvar sem alunos, erro de gravação preservando campos, aluno com QR/código/valor, quitados sem ação de pagamento, normalização, CRC conhecido `123456789 → 29B1`, limites de valor e virada do mês no fuso brasileiro.
- Chromium: `scripts/e2e-payments-pix.py`. Salvar e recarregar Pix sem alunos; QR e conteúdo com R$ 350,99; clipboard de código e chave; 375/844/1440 px sem overflow nem erros JS. Todas as chamadas Supabase são interceptadas com fixtures, inclusive quando `FOC_PIX_URL` aponta para o frontend publicado. Não é login real em produção.
- Capturas desta pasta são de dados fictícios. Barras fixas podem aparecer no meio da captura de página inteira após rolagem.
- Teste SQL em produção com migração aplicada duas vezes na mesma transação: marcador `FOC_030_TEST_OK` provoca rollback integral. Confirma gravação sem alunos, leitura pelo aluno, bloqueio de edição de perfil alheio, preservação de chave legada, isolamento de outro personal e bloqueio anônimo.
- Migração 030 aplicada depois do teste. Consulta posterior: coluna presente, authenticated execute=true, anon execute=false, resíduos das três fixtures=0.
- Detector visual: nenhum alerta. O build mantém o aviso preexistente de bundle acima de 500 kB.
- Não foi realizada transferência bancária real nem criado login persistente de QA.

Referência do payload: [Manual de Padrões para Iniciação do Pix — Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf).

## Produção confirmada

Commit de código `f701c8f` enviado ao main. O domínio `https://focforma.focsmart.com.br` serve `index-BI9JuH6u.js` (HTTP 200), mesmo hash do build local, com configuração, QR e indicador mensal; login abre normalmente. `FOC_PIX_URL=https://focforma.focsmart.com.br python3 scripts/e2e-payments-pix.py` passou para personal e aluno nas três larguras, com todo backend simulado. A validação do backend real foi o teste SQL com rollback descrito acima.
