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
- [ ] 1. API + cliente do app (`executor`): migration, login, escolha, código por e-mail, redefinição, cadastro do treinador, convites e acesso do aluno, Central, limite por e-mail, LGPD; testes — commit: —
- [ ] 2. Tela "Entrar como" (`executor-front`): na entrada, depois da senha/código; celular e PC; e2e — commit: —
- [ ] 3. Revisão de segurança independente; `mvn verify` completo; e2e de login, senha, código e convite — commit: —
- [ ] 4. PR, CI verde, merge, OTA — run: —

## Fora do escopo
- Troca rápida de conta dentro do app (D5).
- Senha única por pessoa (D2).

## O que ficou para trás
- (preencher na entrega)
