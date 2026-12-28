# Over: grupos e "Como usar" no chat

Situação: Em andamento · Onde: branch `over-chat-guia-23-12` (base `681615ad9`) · Atualizado: 23/12/2026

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

## Passos
- [x] 1. Regra pura: grupos, pedidos, botões do guia e exemplos em `dominio/agente.ts`, com teste — commit/run: —
- [x] 2. Chat: tela inicial, busca de aluno, guia, faixa da primeira vez, dicas do topo, Esc e voltar — commit/run: —
- [x] 3. Configurações › Assistente de IA: "Jeito de responder" com exemplo, preferências com exemplos — commit/run: —
- [x] 4. API: nome sempre "Over", recebido ignorado sem erro — commit/run: —
- [x] 5. Ajuda, JSON do assistente e regras — commit/run: —
- [ ] 6. PR e CI, junto ou depois de `over-seguranca-23-12` (até lá a API ainda altera rascunho, e a tela diz que ele só consulta) — commit/run: —

## Fora do escopo
- Grupos de alterar, publicar e cobrar, e a explicação dos cartões no guia: voltam, se voltarem, com a proposta com confirmação (passo 3 da reforma de segurança).
- Consultas novas do Over (PR #515: financeiro, anamnese, exames, fotos, presença, desafios e gamificação): quando
  entrarem, uma linha por consulta em `PEDIDOS` (`dominio/agente.ts`).
- Avatar próprio: a API ainda guarda, nenhuma tela usa.

## O que ficou para trás
- Dica no X "Fechar" da `ui/Folha`: a peça é de todas as folhas do app e ficou como está.
