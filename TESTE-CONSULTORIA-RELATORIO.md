# Teste ponta a ponta da Consultoria agendada — produção

**Data:** 11/dez/2026, 01:44–02:16 UTC (10/dez, 22:44–23:16 em Brasília)
**Ambiente:** produção real, `https://focforma.focsmart.com.br` + Supabase `sfeqenjhqnktidqnacvg`
**Como:** Chromium (Playwright) usando o site publicado como um usuário usaria (celular 390 px,
fuso America/Sao_Paulo). Telas, chamadas de rede e banco foram conferidos a cada passo.
**Versão testada:** commit `9a4d077` (bundle `assets/index-Dd6QZUHa.js`).

## Contas fictícias usadas (todas APAGADAS no fim)

| Conta | E-mail | Papel |
|---|---|---|
| aluno1 | aiucmt.kiaaivmtq+aluno-teste@gmail.com | aluno (conta grátis) |
| aluno2 | aiucmt.kiaaivmtq+aluno2-teste@gmail.com | aluno (testes de RLS e recusa) |
| personal1 | aiucmt.kiaaivmtq+personal-teste@gmail.com | personal com cortesia |
| personal2 | aiucmt.kiaaivmtq+personal2-teste@gmail.com | personal SEM assinatura (paywall) |

- **CPFs:** gerados aleatoriamente, válidos só pelo dígito verificador. Nenhum CPF real foi usado, e todos foram apagados junto com as contas.
- **Cortesia do personal1:** foi concedida antes do cadastro, gravando a concessão direto no banco. O efeito é o mesmo de "Cortesias pré-concedidas" no `/admin`; usei o banco porque não tenho o login de admin. Ela foi aplicada sozinha na confirmação do e-mail (`cortesia` / `cortesia_admin`).
- **Mercado Pago:** nenhum pagamento real foi feito.

## Passo a passo e resultado

Horários em UTC.

### 1. Cadastro do aluno, confirmação de e-mail e login: PASSOU
- **01:44:51:** `/app/cadastro` (nome, e-mail, senha, CPF, consentimento) mostrou "Confirme seu e-mail para ativar a conta". O Auth registrou `confirmation_sent_at` e o e-mail saiu pelo SMTP Resend.
- **01:45:31:** abri o link de confirmação, montado com o mesmo token que vai no e-mail (`/auth/v1/verify?token=…&type=signup`), no mesmo navegador do cadastro. A conta ficou confirmada. **Não li a caixa do Gmail:** o clique foi feito montando o link a partir do banco.
- **01:47:22:** login pela tela de entrar funcionou.

### 2. Cadastro e login do personal, com perfil público ligado: PASSOU
- **01:45:08:** `/assinar` (nome, CREF, WhatsApp, e-mail, senha, CPF, consentimento) criou a conta.
- **01:46:01:** a confirmação levou a `/app/personal/ativar`. Com a cortesia, foi direto ao painel, com o onboarding aberto.
- **01:46:43:** onboarding em 3 passos (perfil, planos/Pix, local e busca). No passo 3 liguei a página pública e o diretório. O banco ficou com `public_profile_enabled = true`, `discoverable_in_directory = true` e `trainer_onboarding_completed = true`.
- **01:46:51:** a aba Consultorias abriu vazia, sem erro de JavaScript.

### 3. Aluno agenda pelo perfil público: PASSOU
- **01:47:17:** visitante deslogado em `/app/p/personal-teste-consultoria` tocou "Agendar consultoria" e viu "Entre para agendar". O botão Entrar foi para `/app/entrar?voltar=/app/p/personal-teste-consultoria`.
- **01:47:22:** depois do login voltou ao perfil público, como esperado.
- **01:47:23:** agendou para 23:29 em Brasília (02:29 UTC, ~42 min depois), online, com objetivo. A função de pedido respondeu 200 e o pedido foi gravado como `solicitada`, ainda sem link.
- **01:47:27:** o aviso respondeu `push: no_subscription` (personal ainda sem aparelho inscrito) e `email: enviado` para o personal.
- **01:47:32:** "Minhas consultorias" do aluno mostrou "Aguardando (1)", sem link e sem botão Entrar.

### 4. Personal vê o pedido e confirma colando o link: PASSOU
- **01:47:50:** o pedido apareceu em Pendentes com o nome do aluno, o horário, o modo e o objetivo.
- **01:47:51 (negativo):** um link sem `https://` foi barrado com "Cole o link da sala começando com https:// (Meet, Zoom...)".
- **01:47:52:** com o link `https://meet.google.com/tst-cons-ult`, a confirmação respondeu 204. O banco ficou com `confirmada` e o link gravado.
- **01:47:54:** o aviso para o aluno respondeu `email: enviado` (`push: no_subscription`).

### 5. Aluno vê a consultoria confirmada e o botão Entrar: PASSOU
- **01:48:12:** "Confirmada" apareceu, com o botão Entrar travado e o texto "O botão libera 15 minutos antes do horário".
- **02:14:32 (15 min antes):** o botão virou um link para `https://meet.google.com/tst-cons-ult`, que abre em nova aba (aba aberta conferida).
- **02:14:37:** o personal também viu o botão Entrar com o mesmo link.

### 6. Personal marca como realizada, anota e usa "Criar treino para este aluno": PASSOU
- **02:14:38:** "Marcar como realizada" com anotações respondeu 204 e foi para o Histórico como "Realizada", com as anotações visíveis.
- **02:14:53:** "Criar treino para este aluno" abriu `/app/personal/treinos?aluno=<id>` com o seletor já em "Aluno Teste Consultoria (ativo)". O aluno foi cadastrado com convite pendente, objetivo copiado e as anotações nas observações, sem erros de JavaScript.
- **02:15:00:** o aluno viu "Aceitar convite" e aceitou. O vínculo foi feito (`invite_status = ativo`, conta ligada) e em seguida abriu o onboarding do aluno.
- **02:15:13 (personal agenda direto):** "Agendar para um aluno" respondeu 200. A consultoria nasceu `confirmada`, criada pelo personal, e o aviso ao aluno teve `email: enviado`.
- **02:15:25 (aluno existente):** o botão "Agendar consultoria com meu personal" apareceu, e o pedido respondeu 200 como `solicitada`.

### Recusa com sugestão e cancelamento: PASSOU
- **01:51:32:** recusar sem mensagem foi barrado ("Escreva uma mensagem para o aluno...").
- **01:51:32:** recusa com mensagem e horário sugerido respondeu 204. O aviso à aluna2 teve `email: enviado`.
- **01:51:44:** a aluna2 viu "Não confirmada", a mensagem e "Horário sugerido: dom., 13/12 às 00:51". O botão "Pedir no horário sugerido" preencheu a data e o novo pedido foi criado.
- **01:51:49:** a aluna2 cancelou com motivo. O banco ficou com `cancelada`, `cancelado_por` = a aluna e o motivo salvo. O aviso ao personal teve `push: sent` e `email: enviado`.

### 7. Notificações push e e-mail: E-MAIL PASSOU; PUSH PASSOU ATÉ O SERVIÇO DE PUSH
- **E-mail:** a função respondeu `enviado` em todos os eventos. No log anti-duplicidade há 10 e-mails: pedido, confirmação, recusa, cancelamento, agendamento direto e lembretes. Não conferi a caixa do Gmail.
- **Push (01:50:39):** inscrevi o personal1 num Chromium com perfil normal. A janela anônima do Chromium não suporta push ("Chrome currently does not support the Push API in incognito mode").
- **Push, envios seguintes:** os pedidos e o cancelamento enviados ao personal1 responderam `push: sent`. A inscrição ficou com `failure_count = 0` e `last_used_at` atualizado, ou seja, o serviço de push aceitou a mensagem.
- **Push na tela:** não verifiquei se a notificação aparece no aparelho, porque o navegador automatizado não mostra notificações.
- **Push do aluno:** não foi possível inscrever o aluno; veja o item F1.

### 8. Negativos (RLS e paywall): PASSOU
Feitos direto na API real, com o token de cada conta:

| Teste | Resultado |
|---|---|
| aluno2 lista todas as consultorias / lê pelo id a do aluno1 | 200 `[]` (não vê) |
| personal2 lista consultorias | 200 `[]` (não vê) |
| aluno1 (dono) lista | vê só a dele |
| aluno2 tenta cancelar a do aluno1 | 403 `CONSULTORIA_NAO_ENCONTRADA` |
| personal2 tenta concluir a do personal1 | 403 `CONSULTORIA_NAO_ENCONTRADA` |
| UPDATE direto na tabela (aluno2 e até o dono tentando trocar o link) | 403 `permission denied for table consultorias` |
| anônimo lista | 401 `permission denied` |
| aluno2 agenda com personal2 (sem assinatura) | 403 `PERSONAL_INDISPONIVEL` |
| personal2 tenta agendar direto | 403 `ASSINATURA_INATIVA` |
| personal2 abre `/app/personal/consultorias` | tela "Assinatura necessária" (paywall) |
| link da consultoria depois das tentativas | intacto |

### 9. Lembrete de 1h: PASSOU
- **01:50:05:** o lembrete agendado (`focforma-consultoria-lembretes`, a cada 10 min) pegou a consultoria das 02:29. Gravou `lembrete_enviado_em` e enviou e-mail ao aluno e ao personal.
- Saiu 39 min antes, não 60, porque a consultoria foi marcada só 42 min antes. Para consultorias marcadas com antecedência, a janela de 65 min faz o aviso sair entre 55 e 65 min antes.
- Não houve push no lembrete porque, às 01:50:05, ninguém tinha aparelho inscrito.

### Limpeza: FEITA (02:15:49)
- **Contas fictícias:** as 4 foram apagadas. A exclusão levou junto perfis, CPFs, alunos, consultorias, assinaturas, inscrições de push e logs de aviso. Também apaguei a concessão de cortesia e os registros de atividade dessas contas.
- **Conferência final:** 0 resíduo em todas as tabelas, 0 contas `aiucmt.kiaaivmtq+…` e `samuel@focsmart.com.br` intacto.

## O que falhou ou chamou atenção (erro exato + hora)

- **F1. Página de Privacidade do aluno em branco quando ele não tem personal.** A partir de 01:49:35, `/app/aluno/privacidade` mostrou só o menu. A causa está em `src/pages/student/StudentPrivacyPage.tsx`: com `if (!user || !student) return null`, a página fica vazia para aluno sem vínculo. **Consequência:** o aluno novo, justamente o público da consultoria pelo perfil público, não consegue ativar as notificações e não recebe push de confirmação, recusa ou lembrete (só e-mail). O defeito é anterior à consultoria, mas pega o fluxo novo em cheio.
- **F2. Checkout com e-mail `+alias` da conta do Mercado Pago mostra mensagem genérica.** Às 01:46:09, depois de confirmar o e-mail, o personal2 caiu em "Minha Assinatura" com "Não foi possível abrir o pagamento agora...". O log mostra que a pré-checagem funcionou: `[create-mp-subscription] pagador igual ao recebedor {"credencial":"producao","recebedor_site":"MLB","pagador":"ai***@gmail.com","pagador_igual_recebedor":true}`, com resposta 400. Mas a tela de ativação (`/app/personal/ativar`) não mostra a mensagem específica ("O Mercado Pago não aceita pagar com o mesmo e-mail da conta que recebe..."). Além disso, **nenhum e-mail `aiucmt.kiaaivmtq+…` consegue testar o checkout**, porque o Mercado Pago o trata como a própria conta recebedora.
- **F3. Depois de confirmar o e-mail, o aluno cai na tela de entrar sem aviso.** Às 01:45:40, o link de confirmação levou a `/app/entrar` sem um "E-mail confirmado, entre com sua senha" e sem entrar sozinho. Funciona, mas confunde.
- **F4. "Pedir no horário sugerido" não mantém o modo nem o objetivo.** Às 01:51:44, o pedido original era presencial e o novo saiu online, que é o padrão do formulário. O objetivo também precisa ser digitado de novo.
- **F5. "Criar treino" grava dados genéricos.** O aluno vindo da consultoria é cadastrado com nascimento `1995-01-01` e sexo `F`, como já fazia a aprovação de "Quero treinar com ele". O aluno corrige no onboarding, mas até lá a ficha tem dado que ninguém informou.

## ITENS PARA O SAMUEL CORRIGIR/DECIDIR

1. **Conferir a caixa do Gmail `aiucmt.kiaaivmtq@gmail.com`.** Devem ter chegado 4 e-mails de confirmação de cadastro (01:44–01:45 UTC) e ~10 avisos de consultoria (01:47–02:15 UTC). Confirme que chegaram, se caíram no spam e se o layout está bom; daqui não consigo ler a caixa.
2. **Testar o push num celular real** (Android Chrome ou iOS 16.4+ com o app instalado), entrando como **personal**, e ver a notificação aparecer. Do lado do aluno só dá depois de corrigir o F1.
3. **Decidir se eu corrijo o F1.** Proposta: a página de Privacidade sempre mostra o cartão de notificações e esconde só o painel LGPD quando não há personal.
4. **Testar o checkout real com um e-mail que não seja da conta do Mercado Pago** (outra conta Gmail, sem `+`). Com `+alias` da sua conta o Mercado Pago recusa (F2).
5. **Decidir se as anotações da consultoria ficam visíveis ao aluno.** Hoje ficam ("o aluno também vê", avisado na tela). A alternativa é ter um campo privado só para o personal.
6. **Decidir sobre os dados genéricos do F5.** Opções: manter, perguntar nascimento e sexo ao personal no "Criar treino", ou deixar os campos vazios.
7. **Cortesia de teste:** usei o banco no lugar do `/admin` porque não tenho seu login. Se quiser validar a tela de cortesia, faça uma pré-concessão pelo `/admin`.

## SUGESTÕES DE MELHORIA

1. **Consultorias na barra inferior do celular** (personal e aluno). Hoje só aparece no menu de 3 linhas; para o personal, uma opção é trocar "Pagar" por "Consultorias".
2. **Aviso no Painel do personal** com o número de consultorias pendentes, igual ao de "Solicitações", e um card "Próxima consultoria" com o botão Entrar.
3. **"Pedir no horário sugerido" mantendo modo e objetivo** do pedido original (F4).
4. **Mensagem específica de pagador = recebedor** também na tela `/app/personal/ativar` (F2).
5. **Aviso "E-mail confirmado"** na tela de entrar quando o aluno vem do link (F3), ou login automático.
6. **Preferência própria "Consultorias"** nas notificações. Hoje só respeita o liga/desliga geral.
7. **Adicionar à agenda (.ics / Google Agenda)** ao confirmar a consultoria. Sem custo e reduz faltas.
8. **Horários disponíveis do personal** (dias e faixas). Hoje o aluno escolhe qualquer horário e o personal recusa os ruins.
9. **Segundo lembrete 10 min antes**, só push, com o link da sala. O de 1h já sai por e-mail e push.
10. **Duração escolhida pelo personal** ao confirmar (hoje é fixa em 30 min no pedido do aluno).

## Resumo

| Item | Resultado |
|---|---|
| 1. Cadastro aluno + confirmação + login | Passou (confirmação pelo link do token, sem ler o Gmail) |
| 2. Cadastro personal + perfil público | Passou (cortesia pré-concedida pelo banco) |
| 3. Aluno agenda pelo perfil público | Passou |
| 4. Personal confirma com link | Passou |
| 5. Aluno vê confirmada + Entrar | Passou (liberou às 02:14, 15 min antes) |
| 6. Realizada + anotações + Criar treino | Passou (builder com o aluno selecionado) |
| 7. Push + e-mail | E-mail passou; push aceito pelo serviço (personal); aluno não consegue ativar push (F1); exibição no aparelho não testada |
| 8. RLS + paywall | Passou |
| 9. Lembrete 1h | Passou (e-mail para os dois) |
| Limpeza | Feita, 0 resíduo |

---

## Correções F1–F5 (11/dez/2026, 02:20–02:45 UTC)

Commits `2d9e511` (F1–F4) e `d37f0a4` (F5), mais as migrações 025 e 026. Tudo publicado e conferido no site real com contas fictícias novas, apagadas no fim (0 resíduo).

| Item | Correção | Conferido em produção |
|---|---|---|
| F1 | A página de Privacidade sempre mostra o cartão de notificações. O painel LGPD de saúde e fotos aparece só com personal; sem personal, um aviso explica. | 02:39:56: aluno sem personal vê "Ativar notificações". |
| F2 | A ativação leva o motivo real do erro para "Minha Assinatura". O botão "Tentar de novo" também mostra o motivo. | 02:41:31: com `+alias`, aparece "O Mercado Pago não aceita pagar com o mesmo e-mail da conta que recebe. Use outra conta de e-mail." |
| F3 | O link de confirmação do aluno vai para `/app/entrar?confirmado=1`, com o aviso "E-mail confirmado. Entre com sua senha para continuar.". Com a sessão já aberta pelo link, segue direto. Quem veio do perfil público ("Criar conta grátis") volta para o perfil (`?voltar=`, só `/app/p/<slug>`). | 02:39:40: a confirmação levou o aluno, já logado, de volta a `/app/p/personal-teste-f5`. |
| F4 | "Pedir no horário sugerido" mantém o modo e o objetivo do pedido original. | 02:40:19: formulário com `presencial` e o objetivo original; pedido gravado igual. |
| F5 | Nunca inventar nascimento/sexo. O "Criar treino" e o "Quero treinar com ele" não gravam mais 1995-01-01 / F. Os campos da ficha aceitam vazio (025) e o aluno informa no próprio onboarding: com personal, no assistente (campos obrigatórios, sem valor padrão); sem personal, no passo novo "Complete seus dados", que aparece antes das telas de aluno. No aceite do convite, a ficha recebe o que o aluno já informou. No cadastro manual do personal os dois campos são opcionais ("Não informado"). A avaliação física exige os dados reais e explica o que falta; a lista e o PDF mostram "não informado". | 02:39:45: "Complete seus dados" com campos vazios. 02:40:52: aluno criado pela consultoria com nascimento e sexo vazios. 02:41:10: depois do aceite, ficha com os dados reais e assistente já preenchido com eles. 02:41:16: o personal vê "29 anos · Feminino". |

**Segurança (revisão automática da 025, corrigida na 026):**
- O gatilho que copia nascimento e sexo do perfil para a ficha agora só age quando quem vincula é o próprio aluno.
- O teste mostrou um furo anterior, ligado ao M7: o personal conseguia gravar `students.user_id` direto e vincular uma conta sem o aceite do aluno. Com a consultoria, ele passou a conhecer o id da conta do aluno.
- A 026 bloqueia isso (`VINCULO_SO_COM_ACEITE`). Só o próprio aluno (aceite), o admin ou o servidor preenchem `user_id`; desvincular continua permitido.

**Testes no banco de produção** (transações desfeitas, sem resíduo):
- O aceite real do convite vincula e copia os dados.
- O personal criando ou alterando a ficha com o id da conta de outro é recusado, e nada é copiado.
- Sexo fora de M/F é recusado.

Vitest 147/147, tsc 0, build OK.
