# Item 3 — Menu Mais do personal

Causa: menu sticky e banner sticky no mesmo `top`/z-index; o contêiner de rolagem usava altura percentual sem altura definida, permitindo que os links invadissem o rodapé. Cabeçalho e menu repetiam logout, inclusive durante Ver como.

Correção: menu móvel limitado entre cabeçalho e navegação inferior, área flex com `min-height: 0` e rolagem própria, scrollbar e indicação textual. Aviso de teste dentro do fluxo rolável; rodapé único. Em teste, “Voltar ao admin” preserva a sessão; no uso normal, “Sair da conta”. Uma coluna em 320px, duas a partir de 360px, rótulos com quebra e alvos >=44px. Grupos existentes preservados. Esc fecha o menu.

Validação local:
- Vitest: 263/263; depois da regressão adicional de menu/retorno/Esc, 35/35 focados.
- Typecheck/build PWA aprovados. Aviso já existente: bundle acima de 500kB.
- Detector Impeccable: zero alertas.
- Script reproduzível: `python3 scripts/e2e-more-menu.py`, após build e preview na porta 4791. Para o domínio publicado, definir `FOC_MENU_URL=https://focforma.focsmart.com.br`.
- Chromium: 320×568, 375×667, 667×375 e 1440×900, personal normal e Ver como. Verifica cada link atingível, sem sobreposição no alvo, >=44px; rolagem por eventos touch CDP no móvel, ausência de overflow horizontal, navegação, logout e retorno ao admin, sem erros JS.
- Capturas temporárias: `/tmp/foc-menu-{largura}-{True|False}.png` e `/tmp/foc-menu-bottom-{largura}-{True|False}.png`.

Todas as requisições Supabase são interceptadas com perfis fictícios; não há autenticação real nem leitura/escrita nos dados do Marcos. Viewports Chromium e toque sintetizado não substituem aparelho físico ou Safari/iOS.

Produção confirmada após push de `b921421`: check Cloudflare Pages concluído com sucesso; bundle público `/assets/index-B56J0rEE.js`, igual ao build local, HTTP 200. Os oito cenários do script foram repetidos em `https://focforma.focsmart.com.br` e aprovados, sem erros JS nem overflow. Apenas os assets são reais; autenticação e dados foram simulados, sem acessar o Marcos. Capturas versionadas nesta pasta atualizadas a partir da execução no domínio publicado.
