# Menos cliques no dia a dia

Situação: Em andamento · Onde: branches `menos-cliques-8` (PR 8) e `menos-cliques-5-10` (PRs 5 e 10) · Atualizado: 01/01/2027

## Objetivo
Encurtar os caminhos que o treinador repete todo dia, sem tirar os que já existem e sem encurtar confirmação de pagamento, publicar, excluir ou finalizar pasta.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | A busca global acha alunos | pelo `GET /alunos` de sempre, com `ALUNO_LER`; telas primeiro, alunos embaixo | pedido (31/12); a ordem é da execução |
| D2 | Últimos alunos abertos | só em memória; nome de aluno não vai para o aparelho | execução |
| D3 | "Para revisar" e "Atrasados" em cima da lista | o mesmo filtro Atualização do painel; muda a D10 de `filtros-laterais.md` só para os dois | pedido (31/12) |
| D4 | Lista que falhou ou ainda carrega | o Resumo nunca oferece "Criar": criaria um segundo plano | execução |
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
- [ ] 10. PR 8: "Nova cobrança" na ficha, "Gerar contrato" em Contratos e pendência de pagamento direto no Meu plano — commit/run: —
- [ ] 11. PR 5: folha "Aluno cadastrado" (acesso, pacote e plano) — commit/run: —
- [ ] 12. PR 10: "Enviar todos no app (N)" nas Automações — commit/run: —

## Evidência
Toques contados em `app/e2e/menos-cliques-aluno.spec.ts`, em 390 e 1366 px, pelo caminho antigo e pelo novo no mesmo app; os do passo 10 em `app/e2e/menos-cliques-8.spec.ts`; os dos passos 11 e 12 em `app/e2e/menos-cliques-5-10.spec.ts`: cadastrar, enviar acesso, usar pacote e contratar, 11 → 9; enviar 8 avisos, 8 → 3 (iguais em 390 e 1366 px). Telas no padrão P1 da 4.6, vistas em 390 e 1366 px no claro e no escuro, e uma de cada folha em Areia e Alto contraste.

## Fora do escopo
- Repetir cardio, WhatsApp do Sem registro e escolher vários exercícios (já existem).

## O que ficou para trás
- Entre a releitura da fila e o envio do último aviso passam alguns segundos: um texto que mude nesse meio ainda sai com a versão revisada. Fechar isso pede a API receber o texto lido junto com o enviado.
- O aluno que perdeu o acesso ao app só é descoberto no envio (a API recusa e a folha mostra o motivo): a fila não traz essa informação.
