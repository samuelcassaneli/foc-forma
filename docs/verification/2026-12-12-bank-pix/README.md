# QR Pix do banco — 12/dez/2026

Pedido do Samuel: opção adicional de imagem do banco, com recorte, extração de chave e escolha do QR exibido ao aluno. O fluxo anterior de chave + QR por mensalidade permanece padrão.

## Implementação

- Leitura local por jsQR (carregado sob demanda). PNG/JPEG/WebP até 8 MB e 24 MP; processamento limitado a 1800 px. O print completo nunca é enviado. Seleção manual pelas quatro bordas permite reduzir a região antes da leitura.
- TLV/BR Code, identificador Pix, moeda, país e CRC validados. A imagem é recortada pelas coordenadas detectadas, recebe cinco módulos de margem branca e é decodificada novamente antes de poder salvar. Não é um QR substituto gerado a partir do texto.
- QR estático: chave extraída e valor opcional. Dinâmico: endereço de cobrança não é tratado como chave nem acessado; a tela explica ausência de chave e validade/valor definidos pelo banco. Chave alternativa continua disponível. Valor fixo diferente da mensalidade recebe aviso explícito.
- Tabela privada `trainer_bank_pix` separada dos perfis públicos; validação TLV/CRC também no Postgres. Migração 032 aditiva, sem backfill ou alteração de registros existentes.
- Bucket privado `bank-pix`, PNG até 2 MB. RLS restringe escrita/leitura ao proprietário. Aluno só lê a imagem atualmente selecionada para uma cobrança própria não quitada. RPC retorna somente dados Pix das cobranças autorizadas. URLs assinadas duram cinco minutos e são renovadas na tela; links já emitidos podem continuar válidos até vencer.
- Upload em caminho novo, gravação da configuração e só então limpeza da imagem anterior. Erro de gravação limpa o novo upload e mantém a configuração anterior; erro de upload não muda a configuração. Exclusão de objetos é best effort se houver falha de rede.
- Configuração do QR salva separadamente da chave existente. Remover imagem exige salvar a seleção; alternar para sistema preserva a imagem para reutilização.

## Fontes técnicas

[Manual do Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf) e [jsQR](https://github.com/cozmo/jsQR).

## Validação

Todos os testes de navegador usam APIs simuladas e imagens locais fictícias. Nenhum login, leitura/escrita de dados do Marcos, envio real ou pagamento bancário. O teste de RLS usa registros fictícios dentro de uma transação integralmente desfeita, incluindo a migração de teste.

Comandos reproduzíveis:

```
node scripts/generate-bank-pix-fixtures.mjs
npm test -- --maxWorkers=1
npm run build
npm run preview -- --host 127.0.0.1 --port 4791
python3 scripts/e2e-bank-pix.py
```

`FOC_PIX_URL` seleciona o domínio a validar; `FOC_PIX_OUT` seleciona a pasta de evidências. Todas as APIs continuam simuladas mesmo no domínio público. SQL de isolamento: `supabase/tests/032_bank_pix_rollback.sql` junto da migração, antes de aplicá-la.

- Suíte final isolada: **327/327**, 57 arquivos, `npm test -- --maxWorkers=1`. Em execução concorrente com build e vários Chromium, os testes de consultoria pública e “Pular configuração” atingiram limites de tempo; ambos passaram na suíte isolada sem alterações nesses fluxos. Avisos preexistentes de jsdom/act/chaves React permanecem.
- SQL: CRC, TLV, identificador de transação, caminho de outro personal, isolamento entre personais, leitura restrita do aluno, QR desativado e bloqueio anônimo aprovados. Migração 032 aplicada; verificação: `bucket_public=false`, `rls=true`, `anon_rpc=false`, `test_residue=0`.
- Chromium local: animações **28/28**, fullscreen nativo no primeiro clique **10/10**, envio da avaliação **375/1440**; relatórios anexos. Sem erros JS ou overflow nos cenários registrados.
- Pix local: personal/aluno em 375/1440; QR não-Pix bloqueado, QR sem margem dentro de print, recuperação manual de QR pequeno, upload e gravação com falha, persistência/reabertura, alternância sistema/banco, cópia das duas chaves/código, valor ausente/fixo/divergente e QR dinâmico.
- Build inicial ultrapassou o limite de 2 MiB por entrada do cache PWA. A importação sob demanda do leitor resolveu sem alterar esse limite; o pacote principal permanece abaixo dele.

## Produção

Commit de implementação **`a4c9bf2`**, enviado para `main`. Bundle **`index-DpJsvYAv.js`**, build **`2026-12-12T15:44:16.431Z`**, confirmado no Chromium e em todos os quatro contextos do teste Pix. HTTP direto retornou 403; a checagem pelo navegador confirmou o deploy.

- Pix: **4/4** (personal/aluno, 375/1440), incluindo upload inválido, recorte/margem, recuperação manual, falhas de upload/gravação, persistência, alternância, cópia das chaves e payload, valores e dinâmico.
- Animações: **28/28**, com movimento reduzido. Fullscreen nativo: **10/10**, primeiro clique no montador e biblioteca, controles e retorno. Envio de avaliação: **375/1440**, sem envio real.
- Nenhum erro JavaScript ou overflow nos cenários registrados. Todas as APIs e sessões fictícias; apenas assets públicos carregados da produção. Relatórios e capturas anexos. Capturas mobile/desktop revisadas.
- Commit seguinte contém somente documentação e evidências da publicação.

Limites: Chromium desktop/mobile emulado; sem Safari/aparelho físico ou confirmação de chave no DICT. Validação verifica estrutura e legibilidade, não titularidade/atividade da conta bancária. Um QR dinâmico pode expirar no banco; isso é explicado na tela.
