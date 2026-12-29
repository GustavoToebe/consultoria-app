# Prescrição no envio (22/12; nas peças do treino em leitura desde 29/12)

Situação: Em andamento (passo 5) · Onde: branch `prescricao-no-envio` (base `origin/main` 7a5982333); passos 1 a 4 no branch `prescricao-envio-22-12` · Atualizado: 29/12/2026

## Objetivo
O painel "Prescrição no envio" da revisão mostra o que o aluno via no envio com as mesmas peças da tela do treino em leitura
(29/12, no lugar dos cartões lado a lado de 22/12): um dia, uma variação ou uma seção por vez, com a lista e o item aberto ao
lado no computador e, no celular e em "Ver ao lado", uma coluna em que cada item abre e fecha. Seguem o total do dia, as
opções, os substitutos, as variações, a mobilidade e o aviso de que o plano mudou depois do envio.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| P1 | Colunas | 1 no celular, 2 em 1280–1366, 3 em 1920–2560, 4 em 3440, pela largura medida da área (`colunasDoPrescrito`: 500, 900, 2200), nunca mais que os cartões; "Ver ao lado" = 1 | Gustavo (pedido); limites medidos |
| P2 | Mecanismo | o das telas da consultoria (`treinador/marca/CartoesDoFormulario`): vão fixo, coluna pelo peso estimado, sem medir altura | Gustavo (pedido) |
| P3 | Quantidade | logo depois do nome, em destaque (antes, na outra ponta da linha) | Gustavo (pedido) |
| P4 | Folgas | um cartão baixo no fim, uma linha por nome ("Off ativo: sexta e domingo"; o cardio da folga continua na linha); fora da contagem e dos atalhos | Gustavo (pedido); atalho: executor-front |
| P5 | Atalhos | só quando os cartões passam da altura da janela; com algum cartão fechado eles ficam, porque é onde se expande tudo | Gustavo (pedido); exceção: executor-front |
| P6 | Selo da série | tipo na frente, "set" só cai do Feeder e do Working, percentuais juntos, "falha"; texto inteiro na dica; no celular segue FS/WS (D8 de 11/12) | Gustavo (pedido) |
| P7 | Total do dia | `totalDoDia` (o do editor: primeira opção de cada refeição), gramas inteiras; a fibra sai da linha e fica no texto do leitor de tela | Gustavo (pedido) |
| P8 | Frequência | não existe no cadastro de suplemento nem de medicação: aparece só o que o treinador escreveu (dose, horário, prescrição, observação) | conferido no código |
| P9 | Mobilidade | a versão do envio já é recuperável (`plano_mobilidade_versao` é imutável e guarda `publicado_em`, como treino e dieta); aba com `TREINO_LER` e a funcionalidade `MOBILIDADE` | conferido no código |
| P10 | Aviso "O plano mudou" | outra versão ou outro plano publicado na mesma pasta depois do envio; leva à visualização do plano | Gustavo (pedido) |

### Decisão de 29/12: as peças do treino em leitura (Gustavo, pedido e duas telas aprovadas)
**Substitui P1, P2, P4, P5 e P6** (colunas de cartões, folgas num cartão, atalhos e selos das séries no painel). P3, P7, P8, P9 e
P10 continuam.

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| P11 | Topo | o plano, "Versão N", o previsto e o enviado, e "Abrir no editor"; no PC numa linha, com o plano no título; no estreito, "Prescrição no envio" e o resto embaixo | Gustavo (telas aprovadas) |
| P12 | Abas | contagem em todas; a vazia apagada, com 0 (também quando nada foi publicado) | Gustavo (pedido) |
| P13 | Treino no computador | chips dos dias, faixa da sessão, lista à esquerda e o exercício aberto à direita, a partir de 512 px de área medida (`listaEDetalhe`: vale já em 1280 com o feedback ao lado; a tabela da série vira linhas empilhadas quando a coluna não a comporta) | Gustavo (pedido); limite: executor-front |
| P14 | Celular e "Ver ao lado" | uma coluna; o primeiro item nasce aberto e um não fecha o outro (`useAbertos`) | Gustavo (pedido) |
| P15 | Folgas | um chip apagado no lugar da linha própria; a contagem da aba segue só com as sessões de treino; o painel abre no primeiro dia que não é folga | executor-front (é o que o seletor do editor já faz) |
| P16 | Séries | a tabela do editor sem nada a abrir (`SeriesEmLeitura direta`): esforço embaixo da carga e, numa linha, a técnica por extenso, a observação da série ou o cardio; "—" na carga e no descanso que faltam (nas linhas empilhadas somem, como na tela aprovada); sem repetições, "por tempo", o texto da tela do treino | Gustavo (telas); variante: executor-front |
| P17 | Dieta | o total do dia, a lista de refeições (`ListaDeRefeicoes`, saída do editor) e a `RefeicaoEmLeitura`; substitutos por extenso sob o alimento, no lugar do popover | Gustavo ("a mesma ideia, com as peças que já existem") |
| P18 | Suplementos e medicação | um cartão por momento, um embaixo do outro; sem lista e detalhe: são linhas curtas, que se leem de uma vez | executor-front |
| P19 | Mobilidade | os chips das seções do editor e o cartão da seção que o aluno vê | executor-front |

## Contrato da API
- `GET /atualizacoes/{id}/prescricao/mobilidade`: a mesma resposta de treino e dieta, com `TREINO_LER`.
- Nas três respostas, `atual: { planoId, numero } | null`: a versão publicada agora na mesma pasta. Sem o campo, o aviso não aparece.

## Passos
- [x] 1. Regras puras em `dominio/prescritoDaAtualizacao.ts` com teste — commit/run: —
- [x] 2. Telas (`treinador/revisao/`) — commit/run: —
- [x] 3. API: rota da mobilidade e campo `atual` — PrescricaoDaEpocaIntegrationTest 6/6 local em 22/12 — commit/run: —
- [x] 4. e2e `prescricao-em-cartoes.spec.ts` (3, 5 e 7 sessões em 390, 1280, 1366, 1920, 2560 e 3440) e os specs antigos ajustados — 209 de 209 local em 22/12 (área, `treinos-concluidos-modal` e `sem-faixa-vazia` filtrados) — commit/run: —
- [ ] 5. Peças do treino em leitura (29/12): `treinador/revisao/`, variante `direta` das séries, e2e `prescricao-no-envio.spec.ts` (no lugar de `prescricao-em-cartoes` e `prescricao-chips`). No PC em 29/12, sem commit: tsc e eslint limpos, jest da área verde no código final (545 testes; `treinosConcluidos` e `ajuda` antes dos últimos ajustes), e2e no código final: 130/130 em `prescricao-no-envio`, `revisao-da-atualizacao` e `sem-faixa-vazia` filtrados por esta tela e pelas de treino; `treinos-concluidos-modal`, `prescricao-lado-a-lado` e os casos fora do filtro passaram na rodada anterior, antes dos últimos ajustes das séries. Falta a suíte completa na CI — commit/run: —

## Fora do escopo
- Campo de frequência no cadastro de suplemento e medicação.
- Comparar item a item a versão do envio com a atual.

## O que ficou para trás
- O front não pode subir antes da API do passo 3: sem a rota, a aba Mobilidade mostra erro.
