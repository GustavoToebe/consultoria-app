# Atualizações: pontos de atenção claros, aba Respostas e feedbacks por dia

Situação: Concluída em 15/12/2026 · Onde: branch front/atualizacoes-pontos-de-atencao (um PR por lote) · Atualizado: 15/12/2026

## Objetivo
O treinador vê QUAL é o ponto de atenção (lista e detalhe) e lê as respostas da revisão organizadas, sem mudar regra, contagem,
estado, resposta ou foto (pedidos do Gustavo de 15/12, lotes 1, 2 e 3).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Texto do ponto | Uma função só, `dominio/pontosDeAtencao.textoDoPonto`, sai do fato gravado no envio (`valorObservado`, `limiteVigente`) e do rótulo da pergunta na versão respondida. O chip da lista e a linha do detalhe mostram o mesmo texto: "Dias com treino registrado: 0", "Sono: 4", "Sono: caiu 3 pontos", "Sentiu dores: Sim", "Peso: mudou −2,0 kg", "Quer trocar: item marcado". Os dois exemplos do pedido ("0 dias com treino" e "Dias com treino registrado: 0") diferiam; ficou a forma do detalhe nos dois | Sessão (pedido: mesmo texto nos dois) |
| D2 | Aviso no celular | Não usa a função: o push `ATUALIZACAO_ATENCAO` tem texto fixo, só com o primeiro nome, nunca o ponto | Gustavo, 27/11 |
| D3 | Lista | A API acrescenta só nos itens de `GET /atualizacoes/pagina` os fatos (`atencao[]` com `rotulo`), `enviadaEm` e `inicioDaPasta`; `responsavelId` e `fimDaPasta` em todos os itens. Contagens, abas e `pontosDeAtencao` não mudam | Sessão |
| D4 | Detalhe | Um fato por linha (antes, fatos da mesma pergunta dividiam a linha); a comparação "7 → 4" fica no "O que mudou", que não esconde mais as linhas dos pontos. Legenda "Regra: …" (antes "Sua regra: …") e o link "Ajustar regra" para a tela das regras (a tela não abre numa regra escolhida: não há parâmetro para isso) | Sessão |
| D6 | Respostas da revisão | Peça só do treinador, `treinador/revisao/RespostasDaRevisao` (regras em `dominio/respostasDaRevisao`); a leitura do aluno (`LeituraDasRespostas`) não muda. Grade de 1 a 4 colunas (cartão mínimo de 240 px), cada trecho de cartões curtos dividido por igual; texto acima de 80 caracteres, notas por dia, grade, itens, opções com imagem e informativo ocupam a linha. Barrinha de 10 segmentos: 1 a 3 `perigo`, 4 a 6 `atencao`, 7 a 10 `sucesso` | Sessão |
| D7 | Fotos | Só no Resumo, seção "Fotos" (miniaturas de 160 px, 120 no estreito, carrossel horizontal no estreito), abrindo a foto grande como antes; "Gerar imagem" continua só na ficha (não foi levado para a revisão) | Sessão |
| D8 | Feedbacks por dia | Gráfico de colunas no cartão da linha inteira (altura pela nota, cor pela mesma escala da barrinha, "—" tracejado no dia sem resposta) e "média 10,0 · 4 de 6 dias" ao lado (`dominio/respostasDaRevisao.graficoDosDias`). Texto livre acima de 80 caracteres é o "feedback longo": linha inteira, 16 px, fundo do cartão com a barrinha à esquerda, depois das objetivas e antes dos vazios. A leitura do aluno continua com os chips | Sessão |
| D5 | Sem envio (Atrasadas, Avisaram atraso, Próximas) | A linha suave diz "Data: 15/12 · Pasta 01/12–15/12" | Sessão |

## Passos
- [x] 1. Lote 1: pontos de atenção descritos na lista e no detalhe — commit fa0a5660, PR #297
- [x] 2. Lote 2: aba Respostas da revisão organizada — commit a0e9c2e9, PR #307
- [x] 3. Lote 3: feedbacks por dia em gráfico de colunas com a média, escala única com a barrinha e o feedback longo por último — commit eda3a57a, PR #310
- [x] 4. Sobras: peso com uma casa no Resumo e no cartão da resposta ("80,0 kg", como no "O que mudou"), atalho "Comparar e gerar imagem" nas Fotos do Resumo (leva à aba Evolução, onde já existe o "Gerar imagem") e o tema areia no e2e das respostas — PR das sobras

## Fora do escopo
- Abrir a tela das regras já na regra do ponto (precisa de um parâmetro novo na tela das regras).

## O que ficou para trás
- "Ajustar regra" abre a tela das regras, não a regra do ponto (falta o parâmetro na tela das regras; ver Fora do escopo).
- O "Gerar imagem" não foi trazido para dentro do Resumo: ele compara 2 a 4 datas e precisa da autorização de uso de imagem do aluno, então fica no cartão Fotos da aba Evolução, e o Resumo só leva até lá.
- O ícone verde no cabeçalho das seções pedido no lote 2 não existe no código (nem no `CabecalhoDeGrupo` nem no `Cartao`): não havia o que manter nem explicar.
- Não conferido: a rolagem do "Ver nas fotos ↑" (o e2e só confere o link), celular de verdade e 1366 px fora da guarda `sem-faixa-vazia`.
