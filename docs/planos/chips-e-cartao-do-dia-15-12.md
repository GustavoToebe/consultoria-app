# Chips de reps colados ao campo e cartão "Hoje" da tela do dia (15/12/2026)

Pedido do Gustavo de 15/12, pela Coordenação. App do aluno, só JS/UI (sai por OTA, sem APK). Nenhuma regra de registro
muda e o offline continua igual. Base: `origin/main` em fdd2e2632; branch `front/aluno-chips-e-cartao-hoje`.

## Decisões

- **D1, chips de reps:** os botões rápidos ("3", "6"; meta fixa = um; só "até a falha" = nenhum, regra `repsRapidas`)
  ficam logo abaixo do campo de reps, começando na borda dele, **no lugar da legenda "reps"**, que vira o placeholder
  do campo (com a sugestão de reps, o placeholder continua o número sugerido). A legenda ao lado dos chips foi testada
  e descartada: em 320, 360 e 412 px os chips passavam para baixo do ✓. Chips de 44 px (`ALVO_TOQUE`).
- **D2, linha das legendas:** "sugerido" sob o peso e os chips (ou a legenda) sob as reps numa linha só, centrada na
  altura dos chips: mesma linha de base. A linha guarda 44 px enquanto a meta tem chips, então preencher as reps tira os
  chips sem a tela pular (`LinhaDaSerie`, `testID` `legendas-da-serie-N`).
- **D3, cartão do dia:** a barra ganha o rótulo "x de y séries · a de b exercícios" (séries de `contagemDeSeries`;
  exercício feito = todas as séries marcadas, a mesma régua do "pendente" da tela), sempre visível. A duração **não**
  entra no cartão: já está no resumo ao vivo fixo no topo.
- **D4, ação principal:** "Começar/Continuar: <exercício>" (ou "Ver resumo" e "Treinar de novo") vai para dentro do
  cartão, largura toda, nome longo numa linha com reticências (nome inteiro no `accessibilityLabel`). "Concluir treino"
  fica embaixo, `fantasma` enquanto nenhuma série foi feita e `secundario` depois (regra de concluir igual). O "Ver como
  o aluno" do treinador usa a mesma peça.
- **D5, Outras datas:** a faixa já usava o esmaecido da `FaixaDeChips` (`DatasDaDivisao`); só ganhou `testID`
  (`esmaecido-direita`/`esquerda`) para o e2e.

## Verificações

- typecheck e lint: sem erro.
- jest `src/aluno`, `src/treinador/plano`: 736 passaram (caso novo em `ExercicioAluno.cargas.test.tsx`).
- e2e: `cartao-da-serie.spec.ts` (chips colados em 320/360/412) e `cartao-do-dia-15-12.spec.ts` (novo); `carga-como-dica`,
  `treino-ao-vivo` e `aluno-voltar-e-feito` com o texto e a ordem novos. `ver-como-aluno` (dieta do treinador) falha
  também sem relação com este lote (editor de dieta mudou na `main`).
- Não conferido: aparelho de verdade (Android/iPhone).
