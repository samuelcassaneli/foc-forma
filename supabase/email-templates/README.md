# FOC Forma — Supabase Auth E-mail Templates

Modelos HTML para as templates de e-mail do Supabase Authentication. Copie e cole o conteúdo dos arquivos `.html` abaixo nas telas correspondentes do painel Supabase.

## Instruções de Uso

1. Acesse o painel do seu projeto Supabase em https://app.supabase.com
2. Navegue para **Authentication** → **Email Templates**
3. Para cada template listado abaixo, selecione a aba correspondente, apague o conteúdo padrão e cole o novo HTML

### Template: Confirm Signup (Confirmação de Cadastro)

**Arquivo:** `confirm-signup.html`

**Aba do Supabase:** "Confirm signup"

**Uso:** Enviado quando um novo usuário se cadastra e precisa confirmar o e-mail antes de ativar a conta.

**Variáveis disponíveis:**
- `{{ .ConfirmationURL }}` — link para confirmar o e-mail
- `{{ .Email }}` — e-mail do usuário (opcional)

**Subject sugerido:** "Confirme seu cadastro no FOC Forma"

---

### Template: Invite (Convite)

**Arquivo:** `invite.html`

**Aba do Supabase:** "Invite" ou "Invite user"

**Uso:** Enviado quando um usuário é convidado para acompanhar a plataforma (fluxo de magic link).

**Variáveis disponíveis:**
- `{{ .ConfirmationURL }}` — link de criação de conta / magic link
- `{{ .Email }}` — e-mail do usuário (opcional)

**Subject sugerido:** "Você foi convidado para o FOC Forma"

---

### Template: Reset Password (Redefinir senha)

**Arquivo:** `reset-password.html`

**Aba do Supabase:** "Reset Password"

**Uso:** Enviado pelo link "Esqueci minha senha" da tela de entrar. O link abre `/app/redefinir-senha`, que precisa estar liberado em Authentication > URL Configuration (Redirect URLs: `https://focforma.focsmart.com.br/**`).

**Variáveis disponíveis:**
- `{{ .ConfirmationURL }}` — link único (com expiração) para criar a senha nova

**Subject sugerido:** "Redefina sua senha do FOC Forma"

---

## Paleta de Cores (FOC Smart)

- **Fundo:** #f7f8f7 (branco quase puro)
- **Texto principal:** #16181C (preto/cinza muito escuro)
- **Texto secundário:** #5b6068, #a3a9af (cinza)
- **Accent (botão/borda):** #35C8D8 (cyan/turquesa)
- **Botão primário:** #16181C (texto branco)
- **Link/texto destacado:** #0E7482 (teal acessível)
- **Borda do card:** #dce1de (cinza claro)

## Tipografia

- **Corpo:** Inter (ou Arial como fallback)
- **Headings:** Space Grotesk (ou Inter como fallback)
- **Tamanho mínimo de toque:** 44px (botões)

## Observações

- **Sem emoji, sem neon, sem gradientes** — design sober e profissional
- **Layout via tabelas** — melhor compatibilidade com clientes de e-mail antigos (Gmail, Outlook, Apple Mail)
- **Estilos inline** — evita bloqueio de CSS externo
- **Preheader oculto** — melhora a preview do e-mail na caixa de entrada
- **Max-width: 560px** — otimizado para mobile e desktop
- **Responsivo** — funciona bem em qualquer tamanho de tela

## Suporte

Se precisar fazer ajustes (cores, fonte, cópia) após colar, edite diretamente na aba "Editor" do Supabase, ou crie uma issue no repositório.
