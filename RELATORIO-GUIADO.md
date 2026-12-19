# Montador de treino em wizard guiado — relatório (19/dez/2026)

**Situação: verificado (typecheck, 341 testes, build e prints) e com commit local. Sem push**, aguardando
a aprovação do Samuel.

## O que mudou
- `src/pages/trainer/WorkoutsBuilderPage.tsx` foi reescrito como wizard de 3 passos, na mesma rota
  `/app/personal/treinos` (e `?aluno=<id>` continua funcionando).
- `src/components/trainer/WorkoutWizard.tsx` (novo): moldura em tela cheia (`WizardFrame`), painel
  secundário (`WizardSheet`), lista de alunos, busca compacta de exercícios e painel de ajuste.
- `src/domain/workoutWizard.ts` (novo): helpers puros (padrão 3 × 10-12 / 60 s / 0 kg, passo inicial,
  próxima divisão, linha "4 × 8-10 · 42,5 kg · 90 s", mover para cima/baixo).
- `PrescriptionStepper` ganhou `layout="stacked"` para a grade 2×2. Sem efeito no uso antigo.
- Nada removido: modelos prontos, copiar ficha de outro aluno, modelos salvos (usar, excluir, lote),
  salvar como modelo, divisões A/B/C, treino alternativo, última carga do aluno, observação, vídeo,
  duplicar, remover com Desfazer e aviso de alterações não salvas. As opções avançadas foram para
  painéis secundários.

## Como funciona
O wizard ocupa a tela inteira. O cabeçalho fica fixo (Voltar, "Passo X de 3", barra com
Aluno/Exercícios/Revisão clicáveis e Fechar). O rodapé com o botão principal também fica fixo.
Só o miolo rola.
1. **Aluno**: toque no nome (com busca se houver mais de 6) e depois em "Continuar". Se você
   veio de um aluno (`?aluno=`), este passo é pulado.
2. **Exercícios**: no topo fica sempre o resumo ("Treino A · 3 exercícios" e um chip por
   exercício com a prescrição). Tocar num chip abre o exercício para editar, duplicar ou remover
   (com Desfazer). No miolo:
   - busca com grupos musculares (recentes primeiro). Tocar na miniatura abre o vídeo; tocar na
     linha escolhe o exercício;
   - na mesma tela aparecem séries, repetições, carga e intervalo em steppers grandes 2×2, com
     digitação (carga aceita vírgula, repetições aceita "8-10"), a última carga do aluno e uma
     observação opcional;
   - rodapé: "Adicionar e continuar" e "Concluir exercícios". Se houver um exercício escolhido e
     ainda não adicionado, ele entra ao concluir.
   - Com a ficha vazia aparece "Usar modelo pronto", que abre modelos, cópia de outro aluno e
     modelos salvos.
3. **Revisão**: nome e objetivo da ficha (tocáveis para editar), cada divisão com linhas
   compactas, setas para ordenar, "Adicionar exercício ao Treino X", "Novo treino (B)",
   "Opções do Treino X" (nome, dias, alternativo, remover) e "Modelos". O rodapé tem "Salvar
   ficha do aluno"; depois de salvo, mostra "Concluir".
- **Editar uma ficha existente** usa o mesmo wizard já preenchido e abre na Revisão. Tocar num
  exercício leva ao passo 2 com ele aberto, e dá para voltar pela barra de passos.

## Testes e verificação (19/dez/2026)
- `npm run lint` (`tsc -b`): 0 erros.
- Vitest: **59 arquivos, 341/341 aprovados** (`NODE_OPTIONS=--no-experimental-webstorage`).
  - `src/workoutTemplates.test.tsx`: 11 testes do wizard (passo Aluno, pular com `?aluno`, escolher e
    ajustar na mesma tela com resumo, steppers/vírgula/faixa/duplicar/remover/desfazer, concluir com
    exercício pendente, edição preservando ids, modelo pronto, copiar ficha, confirmação antes de
    substituir, treino alternativo, Voltar) + catálogo e "sem alunos".
  - `src/domain/workoutWizard.test.ts`: 5 testes dos helpers.
  - `src/consultoria.flow.test.tsx`: o atalho "Criar treino para este aluno" esperava o `<select>` do
    montador antigo; agora confere que o wizard abre no passo 2 com "Ana Souza" no subtítulo.
- `npm run build`: OK (PWA, 37 entradas no precache).
- Prints: `python3 scripts/e2e-wizard-prints.py prints-guiado` contra o build de produção
  (`npm run preview`, porta 4791), Supabase 100% simulado (Personal Teste / Ana Souza, nenhum dado
  real lido ou gravado). Em cada tela o script confere rodapé e botão principal dentro da tela,
  resumo visível acima do rodapé, cabeçalho visível, sem overflow horizontal e sem erro de JS; e
  confere o que foi enviado ao salvar (ids `ex-supino-reto-barra`, `ex-remada-curvada-barra`,
  `ex-agachamento-livre`; 4 × 8-10 · 42,5 kg · 120 s). **PASS em 390×844 e 360×740.**
- Prints em `prints-guiado/` (os de 360×740 têm o sufixo `-360x740`):
  `01-passo-aluno`, `02-adicionar-exercicio`, `03-ajustar-series-carga-intervalo`, `04-revisao`,
  `04b-revisao-salva`, `05-edicao-ficha-existente`, `06-edicao-exercicio`. Conferidos um a um.

## Correções feitas na verificação
- **Toast ao adicionar exercício removido:** dois avisos verdes empilhados cobriam metade da lista do
  passo 2. O chip novo no resumo fixo e o contador já confirmam; ficou um anúncio só para leitor de
  tela (`role=status`).
- **Toast de "Ficha salva" removido:** repetia o aviso verde que já aparece na Revisão e cobria os
  botões de baixo. O toast de erro continua.
- **Nomes na Revisão em até 2 linhas** em vez de cortar com reticências (em 360 px aparecia
  "Elevação Lateral com H…").
- Script de prints: o simulador não devolvia a ficha depois de salvar ("Erro ao recarregar ficha
  salva"); agora materializa a ficha salva. Era só o simulador, não o app.

## Ressalvas
- Em 360×740, no passo 2 com exercício escolhido, o campo opcional "Observação para o aluno" fica
  parcialmente abaixo da dobra (o miolo rola; o botão principal e o resumo continuam fixos e visíveis).
- Na Revisão, com mais de ~4 exercícios o miolo rola (o brief permite); cabeçalho e "Salvar" ficam fixos.
- Os chips do resumo mostram ~2 exercícios por vez e rolam para o lado; nomes longos são cortados
  no chip (o nome completo aparece ao tocar).
- A reordenação por arrastar foi trocada por setas na Revisão, que são mais previsíveis no celular.
- Uma divisão nova vazia impede salvar: a validação do servidor exige pelo menos um exercício por
  divisão, como antes.
- `ExerciseCatalogSearch` (a busca antiga em grade) não é mais usada pelo montador. Foi mantida
  porque tem testes próprios.
- Não testado em aparelho real nem com o Supabase real (só Chromium headless com API simulada).
