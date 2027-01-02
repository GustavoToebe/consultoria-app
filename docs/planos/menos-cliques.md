# Menos cliques no dia a dia

Situação: Em andamento · Onde: branch `menos-cliques-5-10` (PRs 8, 5 e 10); o resto já na `main` · Atualizado: 01/01/2027

## Objetivo
Encurtar os caminhos que o treinador repete todo dia, sem tirar os que já existem e sem encurtar confirmação de pagamento, publicar, excluir ou finalizar pasta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A busca global acha alunos | pelo `GET /alunos` de sempre, com `ALUNO_LER`; telas primeiro, alunos embaixo | pedido (31/12); a ordem é da execução |
| D2 | Últimos alunos abertos | só em memória; nome de aluno não vai para o aparelho | execução |
| D3 | "Para revisar" e "Atrasados" em cima da lista | o mesmo filtro Atualização do painel; muda a D10 de `filtros-laterais.md` só para os dois | pedido (31/12) |
| D4 | Lista que falhou ou ainda carrega | o Resumo nunca oferece "Criar": criaria um segundo plano | execução |
| D5 | Cartão Hoje | "Começar treino" leva direto ao primeiro exercício por fazer; "Ver a lista" ao lado abre a lista do dia; "Ver resumo" não muda. "Continuar" mudou em 02/01/2027: volta ao exercício em que o aluno estava, com "Ver a lista" ao lado (`menos-atrito-pacote-a.md`) | pedido (31/12) |
| D6 | ✓ da próxima refeição no Início | só com a marcação ligada e refeição com horário (a ordem do dia não se adivinha); marcada, fica à vista com o ✓ até o horário passar | pedido; o horário é da execução |
| D7 | Marcar vários alimentos | peça `treinador/EscolhaDeVarios` (seleção e rodapé), sem depender da folha da biblioteca, para o item 9 usar em suplementos e ergogênicos; trocar continua um por vez | pedido (31/12) |
| D8 | "Enviar e abrir a próxima" | só em atualização aberta por uma lista; "Enviar feedback" continua, como secundário | pedido (31/12) |
| D9 | Última aba do Financeiro | preferência do aparelho; `?aba=` manda e também é guardada | pedido (31/12) |
| D10 | "Registrar pagamento" na linha | abre a mesma revisão de antes, com a mesma confirmação; continua no ⋯ | pedido (31/12) |
| D11 | Atalhos do Perfil | as favoritas primeiro, cada tela uma vez, só com a permissão | pedido (31/12) |
| D12 | "Aplicar todas ao cadastro" | uma chamada por alteração na rota de sempre (não há rota de lote); conflito num campo não segura os outros, erro geral para; o valor respondido nunca vai ao aviso. Antes de aplicar, relê a anamnese: se o cadastro mudou desde a confirmação, nada entra e a confirmação é pedida de novo | pedido (31/12); a ordem dos erros é da execução |
| D13 | "Visto e próximo" | a mesma marca e permissão da ficha; anda na página da lista e, no último, fecha; não espera a resposta do visto, mas só vale com os exercícios do treino aberto na tela há 0,6 s (duplo clique não marca o seguinte) | pedido (31/12) |
| D14 | "Convidar pelo WhatsApp" | a mensagem é a do convite em lote; aba bloqueada não gera convite; convite que já existe continua pedindo confirmação, também depois de trocar de aba ou de aluno | pedido (31/12) |
| D15 | Setas de aluno na ficha | ordem, busca e filtros da lista, só em memória; trocam a entrada do histórico; só na ficha aberta pela lista | pedido (31/12) |
| D16 | Arrastar no questionário e no post | a peça da 4.12; as setas continuam; pergunta só dentro da seção | pedido (31/12) |
| D17 | Vários suplementos e ergogênicos | a peça da D7; um só passa de 2 para 3 toques, como nos alimentos | pedido (31/12) |
| D18 | "Gerar contrato" em Contratos | escolhe o aluno ali e abre a geração na ficha dele (`?aba=contratos&gerarContrato=1`), onde estão os dados que faltam, o responsável e o link | execução |
| D19 | Pendência de pagamento do aluno | `/aluno/conta?secao=plano`: mesmos toques, sem rolagem até o botão de pagar | pedido (31/12) |
| D20 | Folha depois de cadastrar | própria (`FolhaLiberarAluno`), na ficha do aluno já salvo; a de aprovar interessado depende da inscrição e da rota que cria o aluno, então só as peças são as mesmas (pacote, contratação, mensagem de acesso) | execução |
| D21 | Convite na folha | só no toque em "Gerar convite"; o aviso "Convidar agora" saiu, porque a folha já traz o acesso | execução |
| D22 | Pacote e plano na folha | as folhas de sempre, com a revisão delas; o pacote entra como rascunho | pedido (31/12) |
| D23 | Enviar os avisos de uma vez | um por um pela rota que já existe (sem rota nem migration novas): ela confere permissão e consultoria e recusa o repetido | execução |
| D24 | Aviso que mudou ou saiu | a fila é relida ao confirmar e ao tentar de novo; só vai o que continua com o mesmo texto | pedido (31/12) |
| D25 | Texto editado no cartão | vai no envio de todos e aparece na lista; mudar de página descarta a edição, como já era | execução |
| D26 | Sem resposta do servidor | interrompe o resto; na nova tentativa, o que sumiu da fila aparece como "pode ter sido enviado", sem reenviar | execução |

## Passos
- [ ] 1. Achar e abrir o aluno (PR 1): busca, lupa no Início, Treino/Dieta/Mobilidade no Resumo, WhatsApp e "Marcar compromisso" na ficha — commit/run: —
- [ ] 2. Dois filtros à vista em Alunos (PR 11) — commit/run: —
- [ ] 3. WhatsApp na linha da lista de Alunos (PR 1): `telefone` no `AlunoResumo` do `GET /alunos` e botão antes do lápis — commit/run: —
- [ ] 4. Início do aluno (PR 2): "Começar treino", "Ver a lista" e o ✓ da próxima refeição — commit/run: —
- [ ] 5. Trabalho repetido (PR 3): marcar vários alimentos e "Enviar e abrir a próxima" — commit/run: —
- [ ] 6. Financeiro (PR 4): última aba usada e "Registrar pagamento" na linha — commit/run: —
- [ ] 7. Atalhos no celular do treinador (PR 7) — commit/run: —
- [ ] 8. Ficha e acompanhamento (PR 6): "Aplicar todas ao cadastro", "Visto e próximo", "Convidar pelo WhatsApp" e setas de aluno — commit/run: —
- [ ] 9. Editores (PR 9): arrastar no questionário e no post; vários suplementos e ergogênicos — commit/run: —
- [ ] 10. PR 8: "Nova cobrança" na ficha, "Gerar contrato" em Contratos e pendência de pagamento direto no Meu plano — commit/run: —
- [ ] 11. PR 5: folha "Aluno cadastrado" (acesso, pacote e plano) — commit/run: —
- [ ] 12. PR 10: "Enviar todos no app (N)" nas Automações — commit/run: —

## Evidência
Toques contados em `app/e2e/menos-cliques-aluno.spec.ts`, em 390 e 1366 px, pelo caminho antigo e pelo novo no mesmo app. Passos 4 a 7: `app/e2e/menos-cliques-dia-a-dia.spec.ts`. Em 01/01/2027, ainda sem commit, sobre a `main` de 31/12: 28 casos verdes, 5 vezes seguidas (140/140), e 653 nos specs que mostram a lista de Cobranças; depois do ajuste da letra ampliada, 259 casos (o spec com mais um, `financeiro`, `financeiro-cobrancas-*`, `financeiro-movimentacoes`, `filtros-nas-listas` e `ajuda`). Toques antes → depois, iguais nas duas larguras: começar o treino 2 → 1; marcar a próxima refeição 2 → 1; adicionar 3 alimentos 6 → 5 (o 6 vem do código anterior, 2 por alimento; um alimento só passa de 2 para 3, pelo botão "Adicionar"); enviar e abrir a próxima 2 → 1; registrar pagamento 4 → 3; aba de sempre do Financeiro 1 → 0. Abrir Satisfação no celular: 2 → 1.

Passos 8 e 9: `app/e2e/menos-cliques-ficha-e-editores.spec.ts`. Em 01/01/2027, sobre `menos-cliques-2-7` (b0ba98bd9): 21 casos verdes e 5 vezes seguidas (105/105); depois da revisão independente (convite guardado, "Visto e próximo" só com os exercícios na tela, releitura antes do "Aplicar todas"), 27 casos e 135/135, e 368 nas telas vizinhas; com o que fica de fora por permissão, a releitura após erro e a trava do toque duplo, 28 casos, no Chromium 1194. Toques antes → depois, iguais em 390 e 1366 px: aplicar 4 alterações da anamnese 8 → 2; dar o visto e abrir o próximo treino 5 → 1; convidar pelo WhatsApp 3 → 1; próximo aluno na mesma aba 3 → 1; no questionário, pergunta 3 lugares 3 → 1, 4ª opção para o começo 3 → 1 e 3ª seção para o começo 2 → 1; no post, 1ª página para o fim 3 → 1; 3 suplementos 6 → 5 e 3 ergogênicos 6 → 5 (o 6 vem do código anterior, 2 por item). O arraste conta como um toque. Telas vizinhas (57 specs): 1018 verdes, 103 pulados e 7 falhas: 2 em `posts.spec.ts`, resolvidas, e as 5 de "O que ficou para trás".

Continuação do aluno (`menos-atrito-pacote-a.md`): `app/e2e/menos-atrito-aluno.spec.ts`, em 390 e 1366 px. Próximo exercício com descanso correndo, 2 → 1; continuar o treino, 2 → 1. Trocar a primeira de duas fotos: 2 toques, conferidos no `ajustar-foto.spec.ts`; antes eram 8, por leitura da tela antiga. Escrito em 02/01/2027; falta a CI.

Passos 10 a 12: Toques contados em `app/e2e/menos-cliques-aluno.spec.ts`, em 390 e 1366 px, pelo caminho antigo e pelo novo no mesmo app; os do passo 10 em `app/e2e/menos-cliques-8.spec.ts`; os dos passos 11 e 12 em `app/e2e/menos-cliques-5-10.spec.ts`: cadastrar, enviar acesso, usar pacote e contratar, 11 → 9; enviar 8 avisos, 8 → 3 (iguais em 390 e 1366 px). Telas no padrão P1 da 4.6, vistas em 390 e 1366 px no claro e no escuro, e uma de cada folha em Areia e Alto contraste.

## Fora do escopo
- Repetir cardio, WhatsApp do Sem registro e escolher vários exercícios (já existem).

## O que ficou para trás
- Quatro casos de WhatsApp em `menos-cliques-aluno.spec.ts` leem o endereço da aba nova cedo demais: falham no Chromium 1243 e passam no 1194, o do Playwright do projeto. Trocar por `waitForURL`.
- Entre a releitura da fila e o envio do último aviso passam alguns segundos: um texto que mude nesse meio ainda sai com a versão revisada. Fechar isso pede a API receber o texto lido junto com o enviado.
- O aluno que perdeu o acesso ao app só é descoberto no envio (a API recusa e a folha mostra o motivo): a fila não traz essa informação.
