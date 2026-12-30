# Carga e ajustes (folha do aparelho no treino do aluno)

Situação: Em andamento · Onde: branch `carga-e-ajustes` · Atualizado: 29/12/2026

## Objetivo
A folha "Montagem" vira "Carga e ajustes": o total e o peso vêm primeiro, os nomes deixam de ser técnicos e anotar um ajuste
não exige apelido.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Desenho | Pedido e duas prévias de 28/12 (folha com "Pino da máquina" e "Anilhas dos lados", ajustes em segunda tela, cartão "Da última vez" na série). Em 29/12 as abas deram lugar à linha do equipamento com "Trocar"; no PR 2 o pino passou a desenhar a pilha da máquina quando as placas são conhecidas (`carga-e-bateria.md`) | Gustavo |
| 2 | Contrato | Dado gravado, sincronização, offline e contrato com o servidor não mudam; registro antigo abre igual | Gustavo |
| 3 | Comparação | Anotar só um ajuste com a máquina automática não pode sumir com a última carga nem com o recorde de quem não informava máquina; se depender do servidor, PR separado | Gustavo |
| 4 | Sem cópia automática | A montagem não vai sozinha para as próximas séries; "Usar" conta como carga digitada pelo aluno. **Mudou em 29/12** (`carga-e-bateria.md`): a folha abre com as anilhas já montadas; nada entra na série antes de "Usar" | Gustavo |
| 5 | Primeira máquina | A primeira do exercício tem id `padrao-<exercicioId>` e, sem alavanca de resistência, não forma grupo de comparação (app e `@Formula`); nenhum registro antigo muda de grupo. A API publica antes do app | executor |

## Passos
- [ ] 1. Comparação por máquina (item 7): teste primeiro, depois a correção — commit/run: —
- [ ] 2. Regras puras da folha em `dominio/` — commit/run: —
- [ ] 3. Folha, ajustes, série e séries com etapas, com os e2e — commit/run: PR #589; correções da revisão de 28/12 ainda sem commit;
  e2e de `carga-e-ajustes`, `aparelho-na-serie` e `carga-extra-e-academia` com 47 aprovados no PC
- [ ] 4. Ajuda, novidade e `docs/regras`; revisão independente; PR — commit/run: textos e geradores feitos em 28/12, sem commit;
  faltam a revisão independente, as suítes completas e o PR (a novidade está com `prs: []`)

## Fora do escopo
- Treinador prescrever a posição da alavanca.

## O que ficou para trás
- Conferir no celular de verdade (Android e iOS): arrastar para fechar a partir dos ajustes, teclado e leitor de tela. Só a web foi
  vista.
- Celular: arrastar a folha para baixo na tela "Ajustes da máquina" volta ao peso em vez de fechar; acertar pede mexer em `ui/Folha`,
  usada em outras telas (revisão do PR #589, 28/12).
- A anilha de 0,5 kg não está na grade (nove pesos e o "Outro"); entra pelo "Outro" ou pela Minha academia.
