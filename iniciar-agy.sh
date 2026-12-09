#!/bin/bash
# Inicia o agy interativo para construir o FOC Forma (tmux foc-forma).
export PATH="$HOME/.local/bin:$PATH"
cd "$(dirname "$0")"
agy --dangerously-skip-permissions --mode auto --effort high -i "Leia o CLAUDE.md deste diretório e construa o projeto conforme descrito, de forma autônoma. Comece pelo planejamento, depois implemente módulo por módulo, testando cada um. Registre decisões no CLAUDE.md. O Supabase ainda não tem as chaves configuradas — construa com a integração preparada e marque claramente onde entram a URL e a chave anônima quando o Samuel fornecer."
