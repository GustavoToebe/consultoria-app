# Tela do exercício do aluno em sanfona

Situação: Em andamento · Onde: branch `front/exercicio-sanfona` (saída da `origin/main` `ef6147f58`) · Atualizado: 15/12/2026

## Objetivo
Deixar a tela de execução do exercício (`app/src/aluno/ExercicioAluno.tsx` e peças) mais enxuta e premium, no mesmo DNA visual da `TabelaDeBlocos` do treinador: controles com `RAIO_CONTROLE` (10), séries em sanfona (uma aberta, as outras em linha) e a progressão integrada ao cartão em vez de caixas soltas. Sem mudar regra de domínio, offline, prévia do treinador, colunas da web larga nem acessibilidade.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Raio dos controles (`CampoNumericoGrande`, `BotaoDePasso`, `MarcarSerie`, `BotaoDaSerie`) | `RAIO_CONTROLE` (10); linha fechada 12, cartão aberto 14 (`RAIO_DA_LINHA`, `RAIO_DO_CARTAO_ABERTO` em `CartaoDaSerie`) | Gustavo (pedido de 15/12) |
| D2 | ✓ incompleto | borda sólida de 1 px sobre `campo`, sem tracejado; pronto na cor de ação (`acao`/`sobreAcao`), feito verde | Gustavo |
| D3 | Sanfona das séries | aberta = primeira não feita ou a pendente tocada (`focoUid`, só vale enquanto ela segue pendente); pendente fora de foco = `LinhaFechadaDaSerie` (botão `aria-expanded`); vale também para etapas e cardio; feita fecha numa linha (resumo, lápis, ✓ que desmarca) | Gustavo |
| D4 | Editar × desmarcar (regra de 14/12 preservada) | lápis ou corpo da linha abre "Editando"; Salvar nunca desmarca; Cancelar regrava `edicao.antes`; desmarcar só com o ✓ da linha fechada | Gustavo |
| D5 | Rodapé do cartão aberto | uma linha: "Último: …" ou "Sem registro anterior" (ou Cancelar) à esquerda; chips "3 reps"/"6 reps" sempre visíveis (selecionado em destaque) e "Repetir anterior" à direita | Gustavo |
| D6 | Progressão | `avisoDeRepeticoes` num bloco âmbar no cartão aberto e numa faixa fina na base da linha feita; a frase "As sugestões de hoje…" dentro do `BlocoDaCargaDeTrabalho` (sem cartão solto) | Gustavo |
| D7 | `BlocoDaCargaDeTrabalho` | sanfona sempre independente, com ou sem registro anterior (sem registro nasce aberto e minimiza para "Sem registro anterior") | Gustavo |
| D8 | Topo | Vídeo, Guia (nome acessível "Como fazer …"), Descanso e Nota, todos com ícone; `kg \| Placas` compacto na faixa "Séries X de Y feitas" com a linha do peso da placa logo abaixo | Gustavo (capturas de 15/12) |
| D9 | Sufixo "kg"/"reps" | mantido colado ao número (`sufixoColado`, pedido de 02/12); o "reps" é o sufixo da caixa, nunca o placeholder | Claude, a confirmar |

## Passos
- [x] 1. Raios, ✓ sem tracejado, chips, `CartaoDaSerie` com `compacto`/`rodape` — commit: a preencher
- [x] 2. `LinhaDaSerie` em sanfona, `LinhaFechadaDaSerie`, `FaixaDeProgressao`, etapas e cardio — commit: a preencher
- [x] 3. `BlocoDaCargaDeTrabalho`, `EscolhaDePlacas` (hook `useEscolhaDePlacas`) e topo — commit: a preencher
- [ ] 4. Jest (`ExercicioAluno.cargas`, `cargaDesconhecida`, `previa`, cardio) — evidência: a preencher
- [ ] 5. e2e (`aluno-layout-exercicio`, `exercicio-aluno`, `zz-aluno-exercicio-redesenho` e correlatos) no GitHub Actions — run: —
- [ ] 6. Conferir 360/390 px, as 9 paletas, alto contraste, prévia e `emColunas` na tela — evidência: —

## Fora do escopo
- Mudar valor de token, tipografia ou peça compartilhada além dos raios dos controles do aluno (`CampoNumericoGrande` e `BotaoDePasso` também aparecem em outras telas do aluno).
- Série feita de etapas e de cardio continua no cartão cheio (só a pendente fecha).

## O que ficou para trás
- O texto visível "Como fazer" virou "Guia" por causa das capturas; confirmar com o Gustavo.
- O sufixo colado (D9) difere das capturas (sufixo à direita da caixa); confirmar.
