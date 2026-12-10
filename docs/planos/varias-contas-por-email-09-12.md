# Várias contas por e-mail (aluno numa consultoria, treinador em outra)

Situação: Em andamento · Onde: branch `feat/varias-contas-por-email` · Atualizado: 09/12/2026

## Objetivo
O mesmo e-mail pode ter uma conta em cada consultoria: aluno do Saraiva e treinador da própria consultoria, ou aluno em duas. Hoje o índice `ux_usuario_email` (V001) deixa um e-mail só no sistema inteiro, e a Central recusa (422 `ADMINISTRADOR_INVALIDO`) o administrador cujo e-mail já é de aluno. Caso real de 09/12: contratação `cfdb1cc1` no Central.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Único por | `(consultoria_id, lower(email))`: dentro da mesma consultoria continua um e-mail por conta | Gustavo (09/12) |
| D2 | Senha | Uma por conta (cada `usuario` mantém o seu hash, MFA e sessões) | Gustavo (09/12) |
| D3 | Entrega | Junto com as frentes da noite de 09/12, com revisão de segurança e testes completos antes do merge | Gustavo (09/12) |
| D4 | Escolha da conta | "Entrar como" só depois da credencial verificada (senha que bateu ou código por e-mail validado), listando só essas contas. Antes disso nada revela quais consultorias usam o e-mail | Handoff (sem enumeração) |
| D5 | Trocar de conta no app | Sair e entrar de novo (a escolha aparece no login). Sem troca rápida dentro do app nesta frente | Handoff (menor caminho) |
| D6 | Limite de tentativas | Por e-mail, valendo para todas as contas juntas | Handoff |
| D7 | Central | Provisionamento olha só contas TREINADOR; conta de aluno com o mesmo e-mail não bloqueia mais (cria a consultoria nova com um usuário novo) | Handoff |

## Contrato
- `POST /auth/login` (e o fluxo de código por e-mail do aluno): 0 contas com a credencial → o mesmo erro de hoje; 1 → como hoje; 2 ou mais → `{ "escolha": { "token": "<curto, uso único, 5 min>", "contas": [{ "usuarioId", "papel", "consultoriaNome", "consultoriaLogoUrl" }] } }`, sem sessão.
- `POST /auth/login/escolher` `{ token, usuarioId }` → a mesma resposta de um login de uma conta (incluindo o passo de MFA, se a conta tiver).
- Redefinição de senha: o pedido continua por e-mail; com várias contas, o e-mail traz um link por conta ("Aluno em X", "Treinador em Y").

## Passos
- [x] 1. API + cliente do app (`executor`): migration, login, escolha, código por e-mail, redefinição, cadastro do treinador, convites e acesso do aluno, Central, limite por e-mail, LGPD; testes — commits: `f1f5dcf0` (API), `78c7dc6d` (app), `e3a5d5f0` (revisão de segurança: limites por conta na sessão, mínimo de dois BCrypts, `LOGIN_BLOQUEADO` na escolha, escolha que não se perde), `8faca1d6` (teste do lote)
  - V146: `ux_usuario_email` → `ux_usuario_email_consultoria (lower(email), consultoria_id)` (sem índice parcial: `usuario.consultoria_id` é NOT NULL desde a V001) e tabela global `escolha_de_conta` (hash do token, usuário, versão das credenciais, canal, 5 min).
  - Mapa dos pontos por e-mail: lista de contas no login (`AuthService.entrar`, sem o `verificarCredenciais` da biblioteca), código (`OtpAlunoService`), redefinição (`RedefinicaoSenhaService`), auditoria do bloqueio (`Auditoria.bloqueioLogin`, uma linha por conta) e seeds de demonstração; por consultoria no acesso do aluno (`AcessoDoAlunoService`, `ConviteService`, `AcessoAutomaticoDoAluno`, `AcessoEmLote`, importações) e no convite de equipe (`EquipeService`); só treinador no cadastro público (`CriacaoDeConta`, `CadastroTreinadorService`) e na Central (`IntegracaoRepositorio.treinadorPorEmail`). LGPD (exportação, anonimização, exclusão), JWT, refresh, push, MFA e sessões já eram por `usuario_id`: nada mudou.
  - `POST /auth/login/escolher {token, usuarioId, codigoMfa?, novaSenha?}`; MFA pedido/errado e "crie sua senha" não gastam o token.
  - App: `RespostaDeEntrada`, `EscolhaDeConta`, `ContaDaEscolha` (`api/tipos.ts`), `rotas.escolherConta`, `SessaoProvider.entrar`/`entrarComCodigo` devolvem a escolha e `escolherConta` abre a sessão.
  - Decisão tomada aqui (para o Gustavo confirmar): o cadastro público de treinador recusa (o mesmo 202 sem envio) só o e-mail que já é treinador; aluno de outra consultoria pode abrir a própria.
- [x] 2. Tela "Entrar como" (`executor-front`): na entrada, depois da senha/código; celular e PC; e2e — commit: `64f47485`
  - `ui/EntrarComo.tsx` (cartões no desenho do `ItemDeLista`, com a logo ou a inicial em neutro), ligada no `ui/EntradaDoPublico.tsx`; regras em `dominio/escolhaDeConta.ts`. MFA e "Crie sua senha" da conta escolhida terminam no `escolherConta` (sem verificação humana); `ESCOLHA_INVALIDA` e Voltar levam ao formulário (no código, ao e-mail: o código já foi gasto). Escolher a conta não mostra o aviso de entrada errada.
  - e2e `e2e/entrar-como.spec.ts` (15 casos: senha → treinador e → aluno, código, MFA, senha provisória, verificação humana, vencido, Voltar, sem conexão, uma conta; 390 e 1280) e as specs de entrada, código, senha provisória, verificação e telas públicas: 97 verdes em 09/12 (commit `64f47485` + spec). Capturas (fora do repositório) de claro e escuro em 390 e 1280, teclado, código, MFA, vencido e sem conexão em 1280. Tema areia não existe antes do login (só claro/escuro do aparelho); contraste alto não conferido.
  - Composição: P3 (lista de ações) com o desenho do `ItemDeLista`, em peça local porque ele não tem lugar para a logo à esquerda; P5 no motivo do Voltar desabilitado e no alerta do erro.
- [ ] 3. Revisão de segurança independente; `mvn verify` completo; e2e de login, senha, código e convite — commit: —
- [ ] 4. PR, CI verde, merge, OTA — run: —

## Fora do escopo
- Troca rápida de conta dentro do app (D5).
- Senha única por pessoa (D2).

## O que ficou para trás
- Tempo do login: no mínimo dois BCrypts (`e3a5d5f0`), então 0, 1 e 2 contas levam o mesmo tempo; 3 ou mais ainda levam mais (`shortcut` no `AuthService`).
- (resolvido em `e3a5d5f0`) O 429 do `/auth/login/escolher` grava `LOGIN_BLOQUEADO` como o login.
- **Pendência (a), risco aberto (revisão de segurança de 10/12):** o convite de equipe (`EquipeService`) cria conta de treinador num e-mail que já é aluno noutra consultoria, sem prova de posse do e-mail. Com isso o dono real perde o cadastro público de treinador (`existeTreinadorComEmail` passa a recusar) e a contratação pela Central (que acha essa conta de treinador da equipe e passa a tratá-la como a do e-mail, em vez de provisionar consultoria nova), e o nome da consultoria que convidou aparece no e-mail de redefinição dele ("Treinador em X"). Responsável: Gustavo decidir (ex.: convite de equipe só vira conta depois de o dono aceitar pelo e-mail).
- **Ruído de `LOGIN_BLOQUEADO` vindo do balde `otp:`:** o limite do código do aluno (`otp:<e-mail>`) que cruza o teto grava `LOGIN_BLOQUEADO` em todas as contas do e-mail, inclusive nas de treinador, que não usam código. Só ruído na auditoria (o login com senha do treinador não é travado, o balde é outro). Responsável: próxima frente de auth, se incomodar.
- Segundo "esqueci a senha" com várias contas derruba os links do primeiro pedido (cada conta ganha um convite novo, que apaga o anterior), igual à conta única de hoje (o token novo de redefinição apaga o anterior); coberto em `VariasContasPorEmailIntegrationTest`.
