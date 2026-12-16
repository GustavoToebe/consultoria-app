# Tela do exercício do aluno em sanfona

Situação: Fase 1 mesclada (#383, `0b23b5c4d`); Fase 2 em andamento · Onde: branch `front/exercicio-sanfona-fase2` (saída da `origin/main` `0b23b5c4d`) · Atualizado: 15/12/2026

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
- [x] 1. Raios, ✓ sem tracejado, chips, `CartaoDaSerie` com `compacto`/`rodape` — commit: 8f61885d2 (+ correções da revisão no commit seguinte)
- [x] 2. `LinhaDaSerie` em sanfona, `LinhaFechadaDaSerie`, `FaixaDeProgressao`, etapas e cardio — commit: 8f61885d2 (+ correções da revisão no commit seguinte)
- [x] 3. `BlocoDaCargaDeTrabalho`, `EscolhaDePlacas` (hook `useEscolhaDePlacas`) e topo — commit: 8f61885d2 (+ correções da revisão no commit seguinte)
- [x] 4. Jest (`ExercicioAluno.cargas`, `cargaDesconhecida`, `previa`, cardio) — evidência: `jest src/aluno src/ui src/dominio` 630 suítes / 11018 testes verdes; typecheck e lint sem erro
- [x] 5. e2e no GitHub Actions (15/12). Suíte completa na branch: 49632490395 (partes 3 e 4 estouraram 45 min) e 49651043850 (8 partes, após merge da main). Falhas da sanfona corrigidas: `carga-sem-botoes` (largura da caixa de reps), `hotfix-seletor-e-datas` (borda direita do segmento; em 360/390 o grupo kg|Placas + Histórico desce para a 2ª linha), `ver-como-aluno-cardio` (aquecimento só no bloco aberto). Reteste na branch 49660346037: só `marca-contato-padroes` falha (6), igual à main (49660351841). As demais falhas da suíte (lista-de-compras-estavel, selos-dieta, comunidade-videos, layouts-e-contratos etc.) também falham na main (49652046440); `aluno-layout-exercicio` e `aluno-layout-treino-do-dia` passaram no reteste (instabilidade). Não rodado localmente.
- [~] 6. Conferência visual (15/12), capturas do Playwright no PC (92 casos verdes: carga-sem-botoes, hotfix-seletor-e-datas, aluno-layout-exercicio, ver-como-aluno-*, zz-aluno-exercicio-redesenho, cartao-da-serie, placas-so-em-maquina, exercicio-aluno): 360/390 px claro/escuro e 1280–3440 px (`emColunas`) vistos. Decisões do Gustavo (15/12): "Guia" fica; sufixo kg/reps/placas no canto direito da caixa; "kg | Placas" + Histórico numa linha só em 360/390 (Histórico só ícone abaixo de 430 px, nome `Histórico de …`, alvo 44). Na prévia do treinador os blocos de cardio ficam abertos (#376). Achado e corrigido: linha fechada com texto no alto (`alignContent: 'center'`). NÃO vistos na tela: as 9 paletas, alto contraste/bordas reforçadas e a prévia do treinador (só testes de cor/medida).
- [x] 7. Fase 2 (fechamento da revisão, 15/12): (a) foco do teclado vai ao cabeçalho da série que abre (`AlvoDoFoco`/`useFocoAoAbrir`, rótulo "Série N aberta" ou "Editando a série N"); (b) um cartão aberto por vez, também com série em "Editando" (`editandoUid`; abrir outra encerra a edição sem perder o digitado); (c) etapa parcial recolhida diz "1 de 2 etapas feitas"; (d) "~32 kg" lido "cerca de 32 kg" no nome acessível. Evidência: `jest src/aluno/ExercicioAluno` 85/85 (novo teste de um cartão por vez); e2e local das specs que usam `Campos.tsx` (montador, carga-como-dica, aluno-series-novas, unidade-de-carga, placas-*, aluno-execucao-resumo-nota, recordes-pessoais, execucao-retestes, aluno-cardio-timer, treino-ao-vivo, aluno-clareza, exercicio-aluno, cores-execucao, cartao-da-serie, zz-aluno-exercicio-redesenho, carga-sem-botoes, hotfix-seletor-e-datas, aluno-layout-exercicio, ver-como-aluno*, auditoria-aluno): 218 casos verdes (1 spec ajustada, ver abaixo). Nenhuma outra tela do aluno usa o campo numérico fora da tela do exercício; o montador do treinador passou.
- [x] 8. Capturas (15/12) com `e2e/exercicio-paletas.spec.ts` (390 px, série 1 feita, 2 aberta, 3 e 4 fechadas): as 9 paletas, no padrão e em Contraste alto + bordas reforçadas, em duas folhas-resumo (`E2E_CAPTURAS`, fora do git). Sem defeito de contraste, borda ou rolagem de lado; as bordas reforçadas aparecem em todas as linhas. Prévia do treinador ("Ver como o aluno") vista em 390 e 1280 px, claro e escuro: idêntica à do aluno, com a faixa da prévia e ✓ desabilitado.

## Fora do escopo
- Mudar valor de token, tipografia ou peça compartilhada além dos raios dos controles do aluno (`CampoNumericoGrande` e `BotaoDePasso` também aparecem em outras telas do aluno).
- Série feita de etapas e de cardio continua no cartão cheio (só a pendente fecha).
- Bloco de cardio com timer em curso não recolhe (o timer vive no cartão); fica aberto junto do bloco em foco.

## O que ficou para trás
- O texto visível "Como fazer" virou "Guia" por causa das capturas; confirmar com o Gustavo.
- O sufixo colado (D9) difere das capturas (sufixo à direita da caixa); confirmar.
- Revisão independente (15/12): corrigidos timer do cardio, prévia da linha fechada com o digitado e "Não enviado", erro de "só números" ao recolher, desmarcar reabre a série e alvo de 44 px dos chips. Ficam abertos: foco do teclado/leitor ao abrir a série (cai no início da página), dois cartões abertos quando uma série está em "Editando" (decisão de produto contra o D3), etapas parcialmente feitas recolhem sem "1 de 2", "~32 kg" no nome acessível (lido "til"), recuo da faixa âmbar no rodapé a conferir em captura.
- Verificação visual feita na Fase 2 (passos 7 e 8); o `emColunas` foi visto na Fase 1.
- Recolher e reabrir uma série com etapas remonta o cartão: o que estava digitado e não gravado some ao desfazer uma etapa (a spec `exercicio-aluno` digita de novo). Limite aceito; se incomodar, subir o rascunho das etapas para a tela.
- `auditoria-aluno.spec.ts` procurava um texto que já não existia desde 14/12 (quebra anterior a esta frente).

### Títulos na execução (16/12/2026)

O título da execução e da prévia mostra o nome inteiro. Se exceder duas linhas no tamanho normal, usa a variante de subtítulo, com quebra de palavras longas sem hifenizar. A troca é o ícone «Trocar exercício». As linhas compactas com corte têm uma ajuda para ver o nome inteiro. Duração e volume usam algarismos tabulares da fonte da interface.
