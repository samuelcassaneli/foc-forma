# Busca do catálogo na montagem de treino — 12/dez/2026

## Implementação

- Substitui o select por busca local sem acentos, caixa ou ordem das palavras, com sinônimos curados (supino/bench press, rosca/curl, puxada/pulley/pulldown, voador/peck deck, afundo/avanço/passada etc.). Não usa texto das instruções para evitar falsos positivos.
- Chips de grupo muscular e categorias de equipamento combináveis, agrupamento por músculo, favoritos/recentes antes dos demais. Preferências só de IDs no aparelho, isoladas por conta; oito recentes. Sem migração.
- Catálogo deduplicado em leitura. Posters reais dos 44 vídeos existentes. Apenas uma prévia de vídeo é montada ao passar o mouse ou tocar; pausa ao sair do viewport. Movimento reduzido desliga hover automático e animações; toque explícito ainda permite assistir. Uploads próprios preservados; mídia ausente/indisponível não impede adicionar.
- Resultados em lotes de 12; campo responsivo com useDeferredValue. Adição sem fechar ou limpar busca, IDs únicos, padrão 3 × 10–12 / 60 s. Confirmação textual animada e contador fixo com salvar.
- Alça com drag desktop e Pointer Events no touch; setas como alternativa de teclado/toque. Preserva IDs e prescrição; serviço existente envia exercícios na ordem visual e RPC deriva sort_order da posição.
- Segue tokens/componentes do redesign claro. Mobile com miniatura à esquerda; grade no desktop. Sem dependência nova.

## Verificação

Scripts: `npm test`, `npm run build`, `python3 scripts/e2e-catalog-search.py` (preview na porta 4791, Python Playwright + Chromium).

O E2E intercepta todas as chamadas Supabase com fixtures fictícias e bloqueia service workers. Valida busca, vídeo decodificando/reproduzindo, adições, favoritos, chips, vazio recuperável, setas, drag desktop, toque via CDP no mobile, payload de salvamento/IDs/carga preservados, persistência, reduced-motion, overflow e erros JS. Não autentica nem escreve no backend real. Não acessa dados do Marcos.

Limites: viewport mobile no Chromium, não aparelho físico; favoritos/recentes não sincronizam entre aparelhos. Nenhum teste autenticado em produção real nesta rodada.

- Vitest: **263/263**, 44 arquivos, aprovados. Dois testes de modelos foram adaptados do select antigo à ação direta, mantendo validação de prescrição padrão e confirmação de substituição.
- Typecheck/build PWA: aprovados (aviso já existente de tamanho do bundle).
- Detector Impeccable: `[]`.
- E2E final: **PASS em 375 e 1440 px**, sem erros JS ou overflow horizontal. Arraste touch via eventos reais CDP; desktop via drag-and-drop. Contador medido dentro do viewport. Screenshots revisados: `foc-search-375.png`, `foc-search-1440.png`.
- Após polimento mobile e portal do contador: **16/16 testes focados** repetidos, build aprovado. O contador usa portal porque a animação do contêiner criava contexto de posicionamento para elementos fixed.
