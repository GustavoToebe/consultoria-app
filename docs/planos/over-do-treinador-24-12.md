# Over do treinador: fontes, método e montagem de plano

Situação: Planejando · Onde: branch `plano-over-posts-24-12` (base `afbe8a69f`) · Atualizado: 24/12/2026

## Objetivo
O Over passa a responder com base nos arquivos do treinador, a seguir o jeito de trabalhar dele e a montar treino e dieta em
rascunho, sempre com prévia e confirmação. O outro plano desta rodada é o [criador de posts](criador-de-posts-24-12.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Texto de fonte | É dado, nunca instrução. Não muda regra, permissão nem ferramenta | Gustavo, 24/12 |
| D2 | Aprendizado | O Over sugere; só vale depois do aceite | Gustavo, 24/12 |
| D3 | Dado pessoal na fonte | CPF, e-mail, telefone, CEP e nome completo de aluno somem antes de guardar; primeiro nome é só marcado; arquivo original descartado | Gustavo, 24/12 |
| D4 | Imagem e PDF escaneado | Vão ao provedor, com aviso, consumo mostrado e `TREINOS_IA_ENVIAR_ARQUIVO_AO_PROVEDOR` | Gustavo, 24/12 |
| D5 | Hormônio e ergogênico em fonte | Trecho "não usado pelo Over": nunca vai ao provedor nas respostas | Gustavo, 24/12 |
| D6 | Material de terceiros | O treinador confirma que pode usar | Gustavo, 24/12 |
| D7 | Anamnese, exames e fotos | **Sem trava**: o Over lê e propõe, em plano novo e em ajuste de plano existente, treino e dieta | Gustavo, 24/12 |
| D8 | Créditos | Franquia de 3.000 por consultoria (no ar desde 24/12; antes de divulgar, variar por plano) e teto por mensagem até 300 se precisar | Gustavo, 24/12 |

Consequência de D3 com D4: na imagem e no PDF escaneado não dá para ocultar antes de enviar. O arquivo vai como está (o aviso
diz isso) e a ocultação vale sobre o texto lido, antes de guardar e de qualquer outro uso.

## A0. O Over sem trava (decisão D7)
- Sai a regra "mensagem que leu anamnese, exame ou foto não propõe" (`AgenteService` e `PreviaDoPlano`, inclusive pelo histórico).
- Antes de montar ou revisar um plano, consulta sozinho o que ajuda: anamnese, lesões, exames, fotos, treinos feitos, atualizações,
  plano atual, Como eu trabalho e fontes. Muda o "consulte só quando a pergunta precisar" do `PromptDoAgente`.
- A prévia ganha "O que levei em conta": o dado e de onde veio. O treinador decide.
- Fotos: compara datas e descreve o que é visível; não estima gordura nem medida. Exames: cita valores e o que o laudo marca fora da
  faixa; não diagnostica, não interpreta causa, não prescreve.
- Limite de fotos e arquivos por mensagem sobe para duas datas com frente, lado e costas. Informar o número e o custo.
- Faltou informação importante: pergunta. Não inventa carga nem valor.
- Na conversa geral, citado um aluno, oferece continuar na conversa dele com um clique, levando o pedido.
- **Não sai:** permissões de quem pede, isolamento, "só os próprios alunos"; aceite do aviso e bloqueio de aluno inativo ou sem acesso
  (dizendo o motivo e o que fazer); CPF, contato e endereço fora do provedor; nada em log; auditoria de foto e exame; texto do aluno é
  dado (o teste de anamnese maliciosa passa a provar que a proposta sai sem obedecer); prévia, clique, só rascunho, Desfazer.
- Atualizar `seguranca-over.md`, `docs/regras`, Ajuda e testes; o PR diz quais testes mudaram.

## Telas (Configurações > Assistente de IA)
A tela atual (nome, tom, avatar, preferências) vira uma tela com três abas; nome, tom e avatar ficam num botão "Aparência do Over".
Celular: abas no topo, lista em cartões. PC: lista à esquerda, detalhe à direita.

1. **Fontes**
   - Botão "Adicionar": vários arquivos (PDF, Word, planilha, imagem) ou "Colar texto". Caixa "Posso usar este material" obrigatória.
   - Antes de enviar imagem ou escaneado: aviso e créditos previstos.
   - Cartão por fonte: nome, tipo, data, situação (lendo, pronta, falhou + motivo), resumo, "Usar em" (Treinos, Dietas, Posts), ligar/desligar.
   - Detalhe: texto lido por parte, com título e página; o que foi ocultado; primeiros nomes para conferir; trechos não usados; editar, renomear, excluir.
   - Depois do envio: 3 perguntas prontas que abrem o chat.
2. **Como eu trabalho**
   - Seções: divisão de treino, volume e séries, descanso, técnicas, exercícios preferidos e evitados, dieta, jeito de falar com o aluno, outros.
   - Cada seção é um texto, um combinado por linha.
   - "Começo rápido": até 8 perguntas com respostas para clicar, todas puláveis.
3. **O que o Over percebeu**
   - Cartões com a sugestão, o motivo ("Visto em 14 de 18 alunos") e Aceitar, Editar, Recusar.
   - Chave "Sugerir coisas novas".
4. **No chat**
   - Número de citação no ponto da frase; o toque abre o trecho da fonte.
   - Cartão "Guardar isso?" numa correção.
   - Prévia do plano novo: plano inteiro, "Por que assim", fontes usadas, "não encontrado" para escolher, Aplicar e Desfazer.

## Tabelas (todas com `@TenantId`, só aditivas)
| Tabela ou coluna | Conteúdo |
| --- | --- |
| `agente_fonte` | nome, tipo, situação, motivo da falha, resumo, perguntas prontas, usar em (3 booleanos), ligada, o que foi ocultado, nomes a conferir, confirmação de uso (quem e quando), caracteres, créditos gastos, versão |
| `agente_fonte_trecho` | fonte, ordem, título, página, texto limpo, texto sem acento, `bloqueado`; índice GIN de busca em português |
| `agente_fonte_arquivo` | bytes temporários, só para imagem e escaneado; apagados ao terminar a leitura ou em 24 h |
| `agente_sugestao` | chave única por consultoria (o recusado não volta), seção, texto, motivo, origem, situação |
| `agente_preferencia.secao` | coluna nova, nula. **As 50 preferências continuam na mesma tabela**, nada é copiado nem perdido: sem seção, Treino cai em "outros", Dieta em "dieta", Apelido e Estilo em "jeito de falar" |
| `agente_configuracao.sugestoes_ativas` | liga e desliga o A3 |
| `agente_proposta_de_plano.novo` e `.explicacao` | proposta de plano novo, com o "Por que assim" e as fontes |

PDF com texto, Word, planilha e texto colado são lidos e ocultados no próprio envio: os bytes nunca são gravados.
Em segundo plano ficam o resumo, as perguntas, as sugestões e a leitura de imagem (fila no banco, `FOR UPDATE SKIP LOCKED`).

## Busca e citação
- Ferramentas só de leitura: `indice_das_fontes` (nomes, resumos, títulos) e `buscar_nas_fontes` / `ler_parte_da_fonte`, no teto de 12.000 caracteres.
- Busca textual do PostgreSQL em português sobre texto sem acento (sem extensão nova). O modelo manda vários termos ("peito", "peitoral", "supino").
- Citação: os trechos vão ao modelo como `search_result` com `citations` ligado. A API devolve a citação presa a um trecho que de fato
  foi enviado, e o servidor confere e numera; "[3]" escrito à mão pelo modelo é apagado.
- **Medida dos 30 casos:** teste fixo, com material fictício, procurando só com as palavras da própria pergunta (pior caso, sem ajuda do modelo);
  acerto = trecho certo entre os 5 primeiros. Abaixo de 85%, paro e trago a alternativa (busca por vetor) com o custo. Medir com o modelo real
  precisa de uma chave de teste e custa cerca de US$ 0,20.
- Medido em 24/12 (A2, `BuscaNasFontesIntegrationTest`): 30 de 30. Leitura otimista: material fictício curto (63 trechos) e perguntas
  com palavras próximas às do trecho; falta conferir com material real.

## Sugestões (A3): de onde vêm e quando aparecem
| Origem | Conta | Mínimo para sugerir | Custo |
| --- | --- | --- | --- |
| Treinos e dietas publicados | no servidor, sem provedor | 5 planos, padrão em 60% ou mais | 0 |
| Mudanças depois de aplicar proposta (90 dias) | no servidor | a mesma mudança 3 vezes | 0 |
| Propostas recusadas (90 dias) | no servidor | o mesmo tipo de mudança 3 vezes | 0 |
| Fontes | junto da leitura da fonte | 1 (o motivo cita fonte e página) | dentro da leitura |
| Correção no chat | ferramenta que só monta o cartão | 1; só o clique grava | dentro da mensagem |

Primeira versão das contas: exercícios por sessão, séries por exercício, descanso, técnicas, exercícios mais usados, refeições por dia.

Diferença no que foi feito (revisão de segurança, 24/12): nada reflete um aluno só. As contas dos planos usam a versão liberada do plano ativo de cada aluno (um por aluno, mínimo 5 alunos, "Visto em 14 de 18 alunos"), não todos os planos publicados; o ajuste depois de aplicar proposta pede 3 alunos diferentes.

## Montar treino e dieta (A4) na política que nega por padrão
- Duas linhas novas em `OperacaoDoAgente`: `montar_plano_treino` e `montar_plano_dieta`, tipo PROPOSTA, escopo aluno da conversa,
  com `AGENTE_USAR`, `ALUNO_LER` e `TREINO_LER`+`TREINO_ALTERAR` (ou as de dieta): as mesmas do editor. Sem linha a API não sobe.
- O modelo recebe a lista compacta de nomes da biblioteca e chama a ferramenta uma vez, com nomes. O servidor casa com a biblioteca;
  o que não casar aparece como "não encontrado" com até 3 candidatos. Aplicar só libera com tudo resolvido.
- O esquema não tem campo de carga. Kcal e macros são calculados pelo servidor. Faltando dia por semana ou objetivo, o Over pergunta.
- Aplicar cria um **rascunho novo** (`PlanoServiceBase.criar` + `salvarRascunho`); o plano atual não muda. Desfazer arquiva o rascunho, se ninguém o editou.

## Limites
| Item | Limite |
| --- | --- |
| Arquivo | 10 MB; 20 por vez |
| Fontes por consultoria | 100, até 3 milhões de caracteres no total |
| Fonte | 200.000 caracteres; PDF com texto até 200 páginas; escaneado até 50 |
| Trecho | até 4.000 caracteres |
| Como eu trabalho | 100 combinados de 240 caracteres |
| Começo rápido | 8 perguntas |

## Créditos estimados (1 crédito = US$ 0,001; franquia atual 1.000)
| Ação | Modelo | Créditos |
| --- | --- | --- |
| Ler PDF com texto, Word, planilha ou texto colado | Haiku | 1 a 8 (típico 2) |
| Ler imagem | Haiku | 2 |
| Ler PDF escaneado | Haiku | cerca de 1 por página |
| Pergunta com fontes | Haiku | 3 a 8 |
| Montar treino ou dieta | Sonnet | 100 a 200 (dentro do teto atual de 200 por mensagem) |
| Sugestões dos planos publicados | — | 0 |

Com 1.000 créditos cabem de 5 a 10 planos novos por mês. São estimativas; a primeira semana mede o real.

## Passos
- [ ] 0. A0 O Over sem trava — commit/run: —
- [ ] 1. A1 Fontes: tabelas, envio, leitura, ocultação, tela — commit/run: —
- [x] 2. A2 Respostas com citação e os 30 casos — commit/run: 3b4d0e135, 949f41883, 9fc48eccf (PR #553; falta testar com o modelo real)
- [ ] 3. A3 Como eu trabalho, Começo rápido e O que o Over percebeu — commit/run: — (servidor pronto na branch `over-como-eu-trabalho`, sem commit; tela pronta em 24/12 na mesma pasta, sem commit; prova: `dominio/comoEuTrabalho.test.ts` e `e2e/como-eu-trabalho.spec.ts`)
- [ ] 4. A4 Montar treino e dieta com prévia — commit/run: — (servidor pronto na branch `over-montar-plano`, sem commit; tela e Ajuda prontas em 25/12 na mesma pasta, sem commit; falta o teste com o modelo real; contrato em `seguranca-over.md`; prova: `AgentePlanoNovoIntegrationTest`, `dominio/planoNovo.test.ts` e `e2e/plano-novo-do-over.spec.ts`)

Uma entrega por branch, cada uma útil sozinha. Em toda entrega: testes com provedor simulado e dados fictícios (duas consultorias, sem
permissão, instrução maliciosa, CPF e nome de aluno, "clara de ovo" com uma aluna Clara, ilegível, sem créditos, falha do provedor,
pedido repetido, citação inventada, exercício fora da biblioteca), `docs/regras`, Ajuda, auditoria, exportação e aviso de privacidade.

## Aviso de privacidade
Uma versão só (`Termos.VERSAO`), para o aluno aceitar uma vez, com: treinando agora (e o desligar no app do aluno), reserva online, o
assistente montando e ajustando planos, e as fontes. Onde o texto do sistema for além do que o Gustavo aprovou em 24/12, ele vê antes.

## Fora do escopo
- Publicar em rede social, imagem gerada por IA, modelo próprio, chat para aluno, fonte por aluno, áudio e vídeo como fonte.

## O que ficou para trás
- (nada ainda)
