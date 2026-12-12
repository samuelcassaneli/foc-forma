# Continuidade FOC Forma — 12/dez/2026

Base: redesign + correções `602e53d`, `e8ed032`, preservados.

- Navbar: `cc5eeb5`; 233 testes + build; Chromium personal/aluno, barra 59,5→45 px, todos os alvos ≥44, expandir ao subir/parar, reduced-motion. Sem escrita no backend.
- Vídeos: `15d40c1`; 237 testes + build; ffprobe 44/44 H.264 540×960; Chromium biblioteca/treino decodifica original e 0,5x/1x; **44/44 MP4 HTTP 200 e Content-Type video em produção via Chromium**. Cliente HTTP Python recebe Cloudflare 1010, inclusive na landing; não é falha dos arquivos.
- Recursos: suíte 246/246 + build; após o ajuste final de posição/rótulo, 22 testes afetados + build e E2E repetidos com sucesso; calendário conta dias únicos concluídos, retenção por coorte do mês anterior (sem base = travessão), cargas máximas por dia/exercício, alternativa com check-in na divisão correta, feedback não lido/responder/resolver/reabrir e resposta do aluno.
- `scripts/e2e-continuity.py`: Chromium local com Supabase totalmente simulado. Personal: adicionar/salvar alternativa, responder/resolver feedback, ficha com frequência/cargas. Aluno: ler resposta, alternar em um toque, reproduzir vídeo e marcar série na alternativa, frequência. Mobile 390 px e ficha desktop 1440 px, sem overflow e sem erros JS.
- Migração `029_alternative_workouts_feedback.sql` aplicada. Testada 2x na mesma transação antes da aplicação (idempotência), com fixtures **desfeitas por exceção intencional** em `029_alternatives_feedback_rollback.sql`: persistência da alternativa, alvo inválido recusado, histórico preservado em edição, resposta/resolução, escrita direta negada, outro personal sem leitura/escrita, aluno lê mas não responde. Marcador `FOC_029_TEST_OK` significa sucesso com rollback, não falha de teste.

As capturas mostram **dados fictícios de teste local**. Algumas capturas de página inteira mostram a barra fixa no meio da imagem, comportamento normal da captura após rolagem. A caixa de feedback é recolhida por padrão; a captura a mostra aberta para inspeção.

O teste com criação/exclusão de duas contas fictícias no backend real foi rejeitado pela revisão automática de aprovação. Não foi executado; autorização explícita solicitada ao usuário. Não confundir o teste local com E2E autenticado em produção. A verificação SQL real foi feita com rollback e a verificação pública dos vídeos não usou contas.

Nenhuma conta/dado do Marcos foi acessado ou alterado. Nenhuma conta de QA criada. Arquivos de spec que já estavam não rastreados foram mantidos intactos.

Deploy final confirmado por leitura em produção: commit `71b6dff`, bundle `index-E3EoHx5R.js` (mesmo hash do build local), tela de login e marcadores dos três itens presentes. Schema 029 com RLS ativo, authenticated SELECT=true / UPDATE=false; resíduo das fixtures SQL = 0.
