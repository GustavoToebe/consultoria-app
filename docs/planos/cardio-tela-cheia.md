# Cardio do aluno em tela cheia

Situação: Feito na branch, falta a fila de lotes · Onde: branch `cardio-aluno-tela-cheia` · Atualizado: 28/12/2026

Vem depois do [C1](cardio-registro-e-imagem.md) e do [C2](cardio-evolucao.md). Só `app/` e `docs/`: sem API, banco, fila, biblioteca
nem módulo nativo novos. Base: `ea9289112`.

## Objetivo
Fazer o cardio ser tão claro quanto o treino: uma casa com o de hoje e a semana, o tempo gigante enquanto o aluno se exercita e um
fim que mostra o que ele fez.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| T1 | O cronômetro e o depois | Um `Modal` só (`JanelaDoCardio`), não rota: a tela de baixo continua montada e o voltar fecha a janela | Execução |
| T2 | Meta | Só no cronômetro do aparelho; avisa uma vez e não para o tempo | Gustavo |
| T3 | Cor da fase | Esforço, não situação: exceção em `docs/design-e-front.md` 4.5 | Gustavo |
| T4 | Recorde | Só com o histórico inteiro carregado; o primeiro do tipo não é recorde; editar não comemora | Gustavo |
| T5 | Nome da fase | O do treinador ("Tiro", "All-out"), não o "FORTE" da prévia | Execução |
| T6 | Esforço de 0 a 10 no celular | Duas fileiras: numa só, cada nota ficaria com 30 px, abaixo do alvo de 44 | Execução |
| T7 | Selo "Recorde" em "Últimos" | Fica de fora: pediria o histórico inteiro só para abrir a casa | Execução |
| T8 | Topo do Treino no celular | Mobilidade e cardio em duas linhas de um cartão só (`AtalhosDoTreino`); no computador, "Cardio" é botão do cabeçalho | Execução |

## Passos
- [x] 1. Regras puras (`dominio/cardioDoAluno`, `semanaDoCardio`, `comemoracaoDoCardio`, `ajustarCampo`) com teste — commit/run: e64d51e90, PR #579
- [x] 2. Tela cheia: durante, intervalado, "Como foi?", "Salvou" — commit/run: e64d51e90, PR #579
- [x] 3. Casa, escolha com meta e "Já fiz"; bloco do treino, faixa, Início e Treino — commit/run: e64d51e90, PR #579
- [x] 4. Testes, Ajuda, regras do módulo e novidade — commit/run: e64d51e90, PR #579

## Evidência (28/12, sobre `ea9289112`, commit e64d51e90)
- `typecheck` e ESLint dos arquivos mexidos: sem erro. Jest relacionado: 108 suítes, 3790 testes.
- e2e do cardio, Início, Treino, exercício, Histórico, mobilidade e Ajuda: passaram, menos 2 casos de `cardio-imagem.spec.ts:112` em 1280,
  que esperam um navegador sem compartilhar arquivo (o Chromium do Windows tem): confirmar na CI.
- Falta: a e2e inteira na CI e o uso num celular de verdade (vibração, tela acesa, letra grande, leitor de tela).

## Fora do escopo
- GPS e relógio ([C3](cardio-gps-e-relogio.md)), batimento e calorias (trava de privacidade), aviso com a tela bloqueada.

## O que ficou para trás
- O uso num celular de verdade (acima).
