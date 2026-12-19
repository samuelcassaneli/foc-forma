# Relatório de correção — vídeos CC0 + UX do montador de treino (19/dez/2026)

Dados usados nos testes e prints: só fictícios (Personal Teste / aluna Ana Souza, nascimento e sexo **não informados**), com o Supabase todo simulado no navegador. Nenhuma conta real foi lida nem alterada. Nenhum preço aparece em tela pública.

## 1. Vídeos CC0 (catálogo de 44 exercícios)

- **41 vídeos trocados** (28 exatos + 13 equivalentes) pelos MP4 CC0 de `cc0-import/` (cópia de `/root/biblioteca-cc0/`). Arquivos copiados **sem reencodificar** (H.264 1280×720, 8 s, sem áudio) em `public/exercise-videos/v2/<id>.mp4`. Pôster JPEG 480×270 gerado no 1 s de cada vídeo, em `v2/<id>.jpg`. Total v2: 18 MB.
- **Nomes pt-BR, IDs, UUIDs do banco e fichas: sem mudança.** Só a URL da mídia muda. `CC0_VIDEO_IDS` + `catalogVideoVersion()` em `src/data/exercisesCatalog.ts` decidem entre v1 e v2. Registros antigos do banco continuam resolvidos em leitura por `withCatalogVideo`. Upload próprio do personal continua com prioridade, e o GIF continua como alternativa quando o vídeo falha.
- **A `v1/` continua publicada sem mudança.** O cache dela é imutável, então clientes antigos não quebram. `public/_headers` ganhou a mesma regra de cache imutável para `/exercise-videos/v2/*`.
- Mapeamento versionado em `cc0-mapping.tsv` (id → arquivo CC0 → exato/equivalente).
- O arquivo CC0 `lat-pull-down.mp4` sobrou: nenhum dos 44 exercícios é puxada frontal aberta (`ex-puxada-frontal` é remada horizontal, então recebeu `seated-cable-row`).

### Sem cobertura CC0 (vídeo atual da v1 mantido)
1. **Crucifixo no Cabo (Crossover)** — `ex-crucifixo-cabo`
2. **Agachamento Búlgaro** — `ex-agachamento-bulgaro`
3. **Aquecimento / Polichinelo Controlado (Casa)** — `ex-polichinelo-cardio`

### Mapeamento completo
| Exercício (pt-BR, mantido) | ID | Vídeo CC0 | Tipo |
|---|---|---|---|
| Flexão de Braços Controlada | `ex-flexao-solo` | `push-up.mp4` | exato |
| Remada / Puxada Horizontal (Costas) | `ex-puxada-frontal` | `seated-cable-row.mp4` | equivalente |
| Barra Fixa Pegada Neutra | `ex-barra-fixa-neutra` | `chin-up.mp4` | equivalente |
| Leg Press 45 Graus | `ex-leg-press-45` | `leg-press.mp4` | exato |
| Afundo Unilateral com Carga | `ex-afundo-carga` | `curtsy-lunge.mp4` | equivalente |
| Mesa Flexora (Posteriores) | `ex-mesa-flexora` | `leg-curl.mp4` | exato |
| Abdução de Quadril com Faixa | `ex-abducao-quadril` | `cable-hip-abduction.mp4` | equivalente |
| Desenvolvimento Sentado com Barra | `ex-desenvolvimento-barra` | `military-press.mp4` | exato |
| Rosca Bíceps com Halteres | `ex-rosca-inversa` | `incline-dumbbell-curl.mp4` | equivalente |
| Mergulho / Paralelas para Tríceps | `ex-mergulho-triceps` | `tricep-bench-dip.mp4` | equivalente |
| Elevação de Joelhos na Barra/Apoio | `ex-elevacao-joelhos` | `lying-floor-leg-raise.mp4` | equivalente |
| Panturrilha Unilateral em Pé | `ex-panturrilha-unilateral` | `bodyweight-standing-calf-raise.mp4` | equivalente |
| Extensão Torácica no Solo (Mobilidade) | `ex-mobilidade-toracica` | `bench-t-spine-mobilization.mp4` | equivalente |
| Supino Reto com Barra | `ex-supino-reto-barra` | `barbell-bench-press.mp4` | exato |
| Supino Inclinado com Halteres | `ex-supino-inclinado-halter` | `incline-bench-press.mp4` | equivalente |
| Voador Peitoral (Peck Deck) | `ex-peck-deck` | `pec-dec.mp4` | exato |
| Remada Curvada com Barra | `ex-remada-curvada-barra` | `bent-over-row.mp4` | exato |
| Remada Unilateral (Serrote) | `ex-remada-unilateral-halter` | `bent-over-dumbbell-row.mp4` | exato |
| Puxada na Polia com Triângulo | `ex-puxada-triangulo` | `v-bar-pull-down.mp4` | exato |
| Face Pull na Polia com Corda | `ex-face-pull` | `cable-face-pull.mp4` | exato |
| Agachamento Livre com Barra | `ex-agachamento-livre` | `barbell-back-squat.mp4` | exato |
| Agachamento Goblet (Halter ou Kettlebell) | `ex-agachamento-goblet` | `dumbbell-goblet-squat.mp4` | exato |
| Cadeira Extensora | `ex-cadeira-extensora` | `leg-extension.mp4` | exato |
| Stiff / Levantamento Terra Romeno | `ex-stiff-barra` | `stiff-leg-deadlift.mp4` | exato |
| Elevação Pélvica com Barra (Hip Thrust) | `ex-elevacao-pelvica` | `barbell-hip-thrust.mp4` | exato |
| Extensão de Quadril na Polia (Coice) | `ex-gluteo-cabo` | `glute-kick-back.mp4` | exato |
| Ponte de Glúteos no Solo (Casa) | `ex-ponte-gluteo-solo` | `bodyweight-glute-bridge.mp4` | exato |
| Elevação Lateral com Halteres | `ex-elevacao-lateral` | `dumbbell-lateral-raise.mp4` | exato |
| Desenvolvimento com Halteres | `ex-desenvolvimento-halter` | `seated-arnold-press.mp4` | equivalente |
| Crucifixo Inverso (Posterior de Ombro) | `ex-crucifixo-inverso` | `machine-reverse-fly.mp4` | exato |
| Rosca Direta com Barra W | `ex-rosca-direta-barra` | `standing-barbell-curl.mp4` | exato |
| Rosca Martelo com Halteres | `ex-rosca-martelo` | `standing-hammer-curl.mp4` | exato |
| Rosca Scott | `ex-rosca-scott` | `ez-bar-preacher-curl.mp4` | exato |
| Tríceps na Polia com Corda | `ex-triceps-polia-corda` | `cable-tricep-extension-with-v-bar.mp4` | equivalente |
| Tríceps Testa com Barra W ou Halteres | `ex-triceps-testa` | `ez-bar-skullcrusher.mp4` | exato |
| Tríceps Francês Acima da Cabeça | `ex-triceps-frances` | `two-arm-dumbbell-extension.mp4` | exato |
| Prancha Isométrica (Core) | `ex-prancha-isometrica` | `side-plank-with-hip-dip.mp4` | equivalente |
| Dead Bug (Estabilidade Lombar / Casa) | `ex-abdominal-dead-bug` | `dead-bug.mp4` | exato |
| Abdominal Supra no Cabo (Crunch) | `ex-abdominal-infra` | `cable-crunch.mp4` | exato |
| Panturrilha Sentado (Sóleo) | `ex-panturrilha-sentado` | `seated-calf-raise.mp4` | exato |
| Mobilidade de Quadril 90/90 | `ex-mobilidade-quadril-9090` | `90-90-hip-crossover.mp4` | exato |

**Para conferir:** os "equivalentes" são variações próximas, não o mesmo movimento. Alguns exemplos: barra fixa neutra → chin-up (pegada supinada); afundo com carga → curtsy lunge; prancha → prancha lateral com elevação de quadril; tríceps corda → barra V; rosca bíceps → rosca inclinada; supino inclinado com halteres → supino inclinado com barra. Vale o Samuel assistir aos 13 e, se algum não servir, tirar o id de `CC0_VIDEO_IDS` (volta sozinho para a v1).

**Ponto de UX:** os CC0 são horizontais (16:9) e os da v1 eram verticais (9:16). No player em tela de celular em pé, o vídeo aparece com faixas pretas em cima e embaixo (ver `depois-05`). Não corta nada, mas a pessoa aparece menor. Se incomodar, a saída é um recorte vertical numa `v3/` (reencodificando).

### Publicação (passo que falta)
O deploy de mídia é o mesmo do app: integração Git do Cloudflare Pages no `main` do `samuelcassaneli/foc-forma` (não existe wrangler nem token no projeto, e nenhum é necessário). Os arquivos já estão no lugar certo e o `npm run build` copia `v1/` e `v2/` para `dist/`. **Falta só:** `git push origin main` (autorização do Samuel). Depois, conferir `https://focforma.focsmart.com.br/exercise-videos/v2/ex-agachamento-livre.mp4` → HTTP 200 `video/mp4`. Cada arquivo tem menos de 1 MB, bem abaixo do limite de 25 MiB por arquivo do Pages.

## 2. UX do montador de treino
- **Fluxo único numerado:** 1 Escolha o aluno → 2 Adicione exercícios (busca + grupos + equipamento; o botão "Adicionar" adiciona sem sair da busca) → 3 Ajuste o treino → 4 Salve a ficha. Os modelos prontos e reutilizáveis desceram para depois do editor (antes ficavam acima do aluno).
- **Campos grandes, sempre visíveis e com rótulo:** Séries | Repetições | Carga (kg) | Intervalo (s). Cada um tem botões − / + (48 px de altura) e aceita digitação direta (`PrescriptionStepper`). No celular, cada campo vira uma linha (rótulo à esquerda, controle à direita); no desktop, ficam 4 colunas.
  - Séries 1–12; carga 0–999 em passos de 1 kg, com vírgula aceita (42,5); intervalo 0–600 s em passos de 15. Repetições aceitam "8-10" (o + vira 9-11) ou "12"; texto livre como "até a falha" continua aceito, e aí os botões ficam desabilitados.
  - "Descanso (seg)" passou a se chamar "Intervalo (s)". O campo no banco é o mesmo (`rest_seconds`).
- **Ações por exercício:** subir/descer, arrastar pela alça (desktop e toque, já existia), **duplicar** (a cópia entra logo abaixo, com id novo), **Vídeo** (abre o player em tela cheia) e **remover com Desfazer** (aviso "X removido do treino" por 10 s; o item volta na mesma posição e com o mesmo id, então o histórico de check-ins é preservado se a ficha ainda não foi salva).
- O botão de salvar duplicado no topo saiu. Ficaram a barra fixa "Treino A · N exercícios / Salvar ficha" e o passo 4.
- Arquivos: `src/components/trainer/PrescriptionStepper.tsx`, `src/domain/prescription.ts` (+ teste), `src/pages/trainer/WorkoutsBuilderPage.tsx`, `src/components/trainer/ExerciseCatalogSearch.tsx` (título opcional).

## 3. Verificação
- `vitest`: **332/332** (2 execuções completas seguidas). Novos testes: helpers de prescrição; steppers + digitação + duplicar + remover/desfazer + salvar com os valores certos; 41 vídeos na v2 e os 3 sem cobertura na v1, com os arquivos existindo.
- `tsc -b`: 0 erros. `npm run build`: OK (`dist/exercise-videos/v1` e `v2`).
- **Ambiente:** neste servidor o Node é 26, e o `localStorage` nativo dele quebra o jsdom (todos os testes que usam `localStorage` falham no `setup.ts`). Rode os testes com `NODE_OPTIONS=--no-experimental-webstorage npm test`. Não mexi no `package.json` porque a flag não existe em Node 20.
- Prints feitos em Chromium (Playwright) com o build de produção e API simulada: `scripts/e2e-builder-prints.py <antes|depois>`. Sem erros JS e sem overflow horizontal. O player tocou `/exercise-videos/v2/ex-agachamento-livre.mp4` (antes: `v1/`).

## 4. Prints (`prints-correcao/`, antes × depois, revisados um a um)
| Arquivo | O que mostra |
|---|---|
| `*-01-montagem-desktop.png` | Montador inteiro em 1440 px: fluxo 1→4, catálogo com pôsteres v2, lista com steppers |
| `*-02-montagem-celular.png` | Celular 390 px na lista de exercícios |
| `*-03-edicao-series-carga-intervalo.png` | Card de um exercício: Séries / Repetições / Carga / Intervalo |
| `*-05-video-agachamento-livre.png` | Player do Agachamento Livre: v1 (antes) × CC0 v2 (depois) |

Na captura de página inteira do desktop, a barra fixa "Salvar ficha" aparece no meio da página. É efeito da captura (o elemento é fixo na tela) e não cobre nenhum texto.

## 5. Pendências
1. `git push origin main` para publicar no Cloudflare Pages (commits ficaram só locais, como pedido).
2. Samuel conferir os 13 vídeos "equivalentes" (lista acima).
3. 3 exercícios sem vídeo CC0: Crucifixo no Cabo, Agachamento Búlgaro e Polichinelo (seguem com o vídeo v1).
4. Decidir se vale um recorte vertical dos CC0 para celular.
5. `cc0-import/` (cópia bruta de 18 MB) não foi commitada. Os vídeos já estão em `public/exercise-videos/v2/`.
