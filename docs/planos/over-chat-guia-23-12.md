# Over: grupos e "Como usar" no chat

Situação: Em andamento · Onde: branch `over-chat-guia-23-12` (base `681615ad9`) · Atualizado: 01/01/2027

## Objetivo
Quem abre o chat vê o que o Over faz e como pedir, sem adivinhar a frase. O assistente se chama Over para todas as
consultorias, e a configuração fica só com o que muda a resposta dele.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Tela inicial | Grupos com 2 ou 3 pedidos prontos. Eram seis no pedido; ficaram quatro só de consulta (Treino, Dieta, Biblioteca, Dúvidas do app) porque o Over deixou de alterar (plano `seguranca-over.md`, da branch `over-seguranca-23-12`, entre os passos 1 e 3) | Gustavo, 23/12; corte pelo coordenador |
| D2 | Pedido pronto | Só enche o campo, com a frase inteira; sem aluno, a busca vem antes | Gustavo, 23/12 |
| D3 | Guia | "Como usar" no lugar da conversa; a faixa da primeira vez convida, nunca abre sozinha | Gustavo, 23/12 |
| D4 | Nome | Over para todos; a coluna fica no banco, sem migration; evento antigo da Auditoria não se reescreve | Gustavo, 23/12 |
| D5 | Onde mora o texto | `app/src/ajuda/conteudo.ts`: o guia, a tela inicial, as Configurações e a Ajuda leem as mesmas frases | Execução |
| D6 | Pedidos por perfil | Cada pedido declara a permissão que a ferramenta confere na API; faltando uma, o próximo da lista entra no lugar | Execução |

| D7 | Força e jeito | Substitui a tela de 29/12 pela prévia aprovada: força à esquerda, jeito à direita, gasto em cada força, créditos no cartão dela; na conversa, a força sobe para o topo (antes ficava acima do campo) | Gustavo, 31/12 (item 14 do plano único) |
| D8 | O Over não faz | Botão da tela certa, com a tela numa lista fechada e a permissão conferida na API | Gustavo, 31/12 (item 15) |
| D9 | Mesmo nome | Lista para escolher; o que distingue vai só ao app | Gustavo, 31/12 (item 15) |
| D10 | Mudar o treino e a dieta | Voltam ao guia (revê a D1, que ficou em quatro grupos): o Over propõe, a pessoa aplica | Gustavo, 31/12 (item 15) |

## Passos
- [x] 1. Regra pura: grupos, pedidos, botões do guia e exemplos em `dominio/agente.ts`, com teste — commit/run: —
- [x] 2. Chat: tela inicial, busca de aluno, guia, faixa da primeira vez, dicas do topo, Esc e voltar — commit/run: —
- [x] 3. Configurações › Assistente de IA: "Jeito de responder" com exemplo, preferências com exemplos — commit/run: —
- [x] 4. API: nome sempre "Over", recebido ignorado sem erro — commit/run: —
- [x] 5. Ajuda, JSON do assistente e regras — commit/run: —
- [ ] 6. PR e CI, junto ou depois de `over-seguranca-23-12` (até lá a API ainda altera rascunho, e a tela diz que ele só consulta) — commit/run: —
- [x] 7. Força e jeito do Over iguais à prévia, na configuração, na conversa e no post (D7) — commit/run: — (branch `over-forca-e-conversa`). Evidência de 01/01/2027: `posts.spec` e `over-forca-e-caminho.spec` verdes; capturas `item14-*` em 390 e 1366 px, claro e escuro. Não conferidos na tela: claro areia e contraste alto (só pelo teste de contraste das peças)
- [x] 8. Botão da tela certa, lista de mesmo nome e "Mudar o treino"/"Mudar a dieta" (D8 a D10) — commit/run: — (branch `over-forca-e-conversa`). Evidência de 01/01/2027: `AgenteCaminhoIntegrationTest`, `FerramentasDeCaminhoTest` e `over-forca-e-caminho.spec` verdes; capturas `item15-*` em 390 e 1366 px, no claro

## Fora do escopo
- Publicar e cobrar pela conversa: o Over mostra o botão da tela (D8).
- Consultas novas do Over (PR #515: financeiro, anamnese, exames, fotos, presença, desafios e gamificação): quando
  entrarem, uma linha por consulta em `PEDIDOS` (`dominio/agente.ts`).
- Avatar próprio: a API ainda guarda, nenhuma tela usa.

## O que ficou para trás
- Dica no X "Fechar" da `ui/Folha`: a peça é de todas as folhas do app e ficou como está.
