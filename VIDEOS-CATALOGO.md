# Vídeos aprovados do catálogo

44 originais de `~/videos-exercicios-finais/ex-*.mp4`, sem reencodificação. IDs conferidos 44=44 com `src/data/exercisesCatalog.ts`; ffprobe confirma H.264, 540×960 em todos. Posters JPEG 270×480 extraídos em 0,1 s.

Hospedagem escolhida: Cloudflare Pages, `public/exercise-videos/v1/`, 18,5 MB de vídeos. Alternativa ao Supabase Storage autorizada no brief: são assets públicos pequenos, entregues pelo deploy/CDN existente, sem usar a franquia de Storage/egress do banco. Cache HTTP imutável por versão; substituir conteúdo exige nova pasta de versão. MP4s não entram no precache do PWA, evitando baixar os 44 na instalação.

Catálogo usa `mediaType: video` (semeado como `media_type: video`). Registros antigos são resolvidos em leitura por ID/ExerciseDB/nome exato, preservando UUIDs, fichas e dados reais; nenhuma atualização em massa no banco. Upload próprio do personal tem precedência. GIF/WebP original continua fallback onde já existia (14 exercícios); os outros 30 mantêm instruções quando offline/sem vídeo.

Biblioteca baixa só posters lazy; player coloca src ao entrar em viewport, autoplay mudo/loop/playsInline, pausa fora da tela/aba, preload none em saveData/2g e metadata nas demais redes. Lento/Normal e tela cheia preservados.

Validação: testes de correspondência de assets, resolução de registros antigos, prioridade de uploads, posters lazy, velocidade e fallback; Chromium com API simulada na biblioteca e no treino do aluno decodificou vídeo real 540×960, mudo/loop e 0,5x/1x, zero erros JavaScript. Não foram criadas contas nem alterados dados de alunos.

## v2 — biblioteca CC0 (19/dez/2026)

41 dos 44 exercícios passaram a usar vídeos CC0 em `public/exercise-videos/v2/` (28 exatos + 13 equivalentes; mapeamento em `cc0-mapping.tsv`). Os vídeos são H.264 1280×720, horizontais, copiados sem reencodificar, com pôster 480×270. A `v1/` continua publicada; Crucifixo no Cabo, Agachamento Búlgaro e Polichinelo seguem na v1 (sem cobertura CC0). A versão de cada exercício vem de `catalogVideoVersion()` em `src/data/exercisesCatalog.ts`. Detalhes em `RELATORIO-CORRECAO.md`.
