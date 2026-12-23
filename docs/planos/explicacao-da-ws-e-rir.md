# Explicação da WS e o RIR da série

Situação: Entregue em 23/12 na branch `decisoes-editor-23-12` (Opção 1, D2 mantida) · Onde: main · Atualizado: 02/12/2026

## Objetivo
A explicação do tipo WS que o aluno lê ao tocar em "WS" diz "Vá até a falha." mesmo quando o treinador deixou o RIR da série em "Não prescrito". A explicação do tipo não deve contradizer o esforço que a série mostra.

## Onde o texto nasce e como chega ao aluno
- **Origem (API):** `api/src/main/java/br/com/treinos/api/consultoria/ConfiguracaoConsultoria.java:194-197`, em `padrao()`. A WS tem `Esforco.deRir(0)` (195) e a explicação "Working set: ... Vá até a falha. Se passar das repetições, ..." (196-197). Back off (198-200) e Top set (204-208) também têm RIR 0, mas a explicação deles não fala de falha. A frase entrou em 391db4ea (05/11/2026). Antes o texto era "Peso livre: 1 repetição na reserva. Máquina: até a falha.", com RIR 1.
- **Espelho (app):** `app/src/dominio/metodologiaPadrao.ts:66-67` não tem a frase, apesar do comentário "ESPELHO EXATO" (28). Os dois já divergem hoje. Não existe teste de paridade entre os dois (como o `catalogoDePermissoesParidade`). `scripts/importacao/planos-lib.mjs:40` espelha só nomes e códigos, sem `explicacao` (conferido).
- **As cópias gravadas, em três camadas:**
  1. **Reserva no código.** `padrao()` é usado quando o plano não tem metodologia. Na API ele serve ao `AlunoAppService.java:90-91` (só arredondamento, tipo de trabalho e instruções, em `ConfiguracaoAluno`) e ao `IndiceVersao.java:57`. A explicação dessa reserva não chega ao aluno: o app usa o próprio `CONFIGURACAO_PADRAO`, que não tem a frase (`dominio/metodologia.ts:180`, `configDoTreino`).
  2. **Receita `METODOLOGIA` de cada consultoria.** É uma cópia de `padrao()` feita por `ReceitasPadrao.java:34-35` em `ReceitaService.garantirPadrao` (`ReceitaService.java:128`), no cadastro, no provisionamento e no primeiro acesso. As V023 e V024 chamam `ReceitasPadrao.todas()` em tempo de execução, então o texto gravado depende de quando a cópia rodou, não do arquivo da migration. A V059 (mesmo commit 391db4ea) apagou as receitas da consultoria do Saraiva. As receitas recriadas depois já vieram com a frase. As consultorias anteriores têm o texto antigo, e todas, antes e depois, podem ter um texto editado pelo treinador.
  3. **Metodologia dentro de cada plano.** O plano gravado sem metodologia recebe uma cópia da primeira receita `METODOLOGIA` (`ReceitaService.metodologiaPadrao`, 152-157). A versão publicada guarda essa cópia em `treino.conteudo().metodologia()` e é imutável.
- **Tela do aluno:** o pacote do aluno traz a versão com `conteudo.metodologia.configuracao`. Daí `configDoTreino` monta `p.config.metodologia`, o `selosDaSerie` (`app/src/aluno/serieDoAluno.ts:28-32`, `explicacaoDoTipo`, `dominio/metodologia.ts:261`) lê o texto, e o `CabecalhoDaSerie` (`aluno/PartesDaSerie.tsx:53`) chama o `TipoDaSerieComExplicacao` (`aluno/TipoDaSerieComExplicacao.tsx:44`), que mostra o balão ao toque. O esforço da série aparece à parte, na meta ("até a falha" ou "N RIR", `dominio/agrupamento.ts:105-108`).
- **Os dois "Não prescrito":** o RIR da série no editor de treino (`treinador/treino/cargaDaSerie.ts:15`) e o RIR padrão do tipo na metodologia (`treinador/marca/CartaoDoTipo.tsx:84`). O `selosDaSerie` recebe só `tipo` e `tecnica` e não vê o esforço da série.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Como a explicação segue o RIR | **Opção 1 (recomendada):** tirar "Vá até a falha." da explicação padrão da WS. A explicação fala só do tipo, e o esforço fica na meta da série. **Opção 2:** montar a frase a partir do esforço (RIR 0 vira "Vá até a falha.", RIR n vira "Pare com n repetições sobrando.", sem RIR não há frase) num lugar só, com o espelho igual. | Opção 1, Gustavo em 23/12 |
| D2 | Cópias já gravadas | Sem migração de dados. Muda só o padrão novo, ou seja, consultorias novas e o espelho do app. As existentes mantêm o texto até o treinador editar a metodologia. As versões publicadas são imutáveis. | proposta |

**Por que a Opção 1:**
- Ela resolve os dois "Não prescrito".
- A Opção 2, baseada no `esforcoPadrao` do tipo, ainda diria "Vá até a falha." quando o treinador limpa o RIR de uma série WS só, que é o caso relatado. Para cobrir esse caso, a frase teria de ser montada na hora, a partir do `esforco` da série. Isso exige uma assinatura nova em `selosDaSerie` e uma regra que sobrescreve um texto que o treinador edita: se ele editar a explicação ou o RIR padrão, a frase gerada e o texto manual podem se contradizer.
- A Opção 1 troca duas strings e os testes, e a meta da série já diz o esforço certo.

## Passos
- [x] 1. API: tirar "Vá até a falha." da explicação da WS em `ConfiguracaoConsultoria.padrao()` (197). Em `MetodologiaTest.java` (95-121), afirmar que a explicação da WS não menciona "falha". O `ReceitasPadraoGarantidasIntegrationTest:109` compara com `padrao()` e continua verde. Executor: `executor` (Sonnet). Aceitação: `mvn verify` verde — commit/run: —
- [x] 2. App: conferir que o texto da WS em `metodologiaPadrao.ts:66-67` fica igual ao da API (hoje já está sem a frase) e acrescentar a mesma afirmação sobre a WS em `metodologiaPadrao.test.ts` (hoje o teste olha só o TOP_SET, linha 38). Executor: `executor-rapido`. Aceitação: `npm run typecheck`, `npm run lint` e `npm test` verdes — commit/run: —
- [ ] 3. Conferir o e2e `e2e/exercicio-aluno.spec.ts:28-30`: o `/Working set:/` e o `/até a falha/` da meta continuam valendo. Rodar só essa spec, sem mudança. Executor: `executor-rapido` — commit/run: —
- [ ] 4. Se o Gustavo escolher a Opção 2: replanejar antes de qualquer código (regra pura em `dominio/` e em Java, assinatura de `selosDaSerie`, comportamento com o texto editado) — commit/run: —

## Riscos
- As consultorias existentes, inclusive a do Saraiva, continuam com "Vá até a falha." na receita e nos planos já criados, até alguém editar a metodologia. Se o Saraiva quiser corrigir as dele, ele edita em Marca › Metodologia. Não haverá script.
- A falta de um teste de paridade entre a API e o app deixou o "ESPELHO EXATO" divergir sem ninguém notar. Um teste de paridade é opcional e não está nos passos.

## Fora do escopo
- O RIR 0 padrão da WS, do Back off e do Top set: é decisão de metodologia do Saraiva, desde 05/11/2026 (391db4ea), e não muda.
- As explicações do FS ("Não chega na falha.") e do Aquecimento ("Fica longe da falha.") também falam de esforço. Ficam para a conversa com o Saraiva.

## O que ficou para trás
- (nada ainda)
