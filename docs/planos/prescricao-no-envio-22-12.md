# Prescrição no envio em cartões (22/12)

Situação: Em andamento · Onde: branch `prescricao-envio-22-12` (base `origin/main` dba955460) · Atualizado: 22/12/2026

## Objetivo
O painel "Prescrição no envio" da revisão usa a largura da tela: cada sessão, refeição ou momento é um cartão lado a lado,
com o total do dia, as opções, os substitutos, as variações, a mobilidade e o aviso de que o plano mudou depois do envio.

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

## Contrato da API
- `GET /atualizacoes/{id}/prescricao/mobilidade`: a mesma resposta de treino e dieta, com `TREINO_LER`.
- Nas três respostas, `atual: { planoId, numero } | null`: a versão publicada agora na mesma pasta. Sem o campo, o aviso não aparece.

## Passos
- [x] 1. Regras puras em `dominio/prescritoDaAtualizacao.ts` com teste — commit/run: —
- [x] 2. Telas (`treinador/revisao/`) — commit/run: —
- [x] 3. API: rota da mobilidade e campo `atual` — PrescricaoDaEpocaIntegrationTest 6/6 local em 22/12 — commit/run: —
- [x] 4. e2e `prescricao-em-cartoes.spec.ts` (3, 5 e 7 sessões em 390, 1280, 1366, 1920, 2560 e 3440) e os specs antigos ajustados — 209 de 209 local em 22/12 (área, `treinos-concluidos-modal` e `sem-faixa-vazia` filtrados) — commit/run: —

## Fora do escopo
- Campo de frequência no cadastro de suplemento e medicação.
- Comparar item a item a versão do envio com a atual.

## O que ficou para trás
- O front não pode subir antes da API do passo 3: sem a rota, a aba Mobilidade mostra erro.
