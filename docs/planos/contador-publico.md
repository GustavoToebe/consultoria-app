# Contador público de treinadores e alunos

Situação: Em andamento · Onde: branch numeros-publicos · Atualizado: 02/01/2027

## Objetivo
A página de download mostra quantos treinadores e alunos usam o Overtraining. São só dois números.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Chave | `TREINOS_NUMEROS_PUBLICOS_HABILITADO`, desligada até o ok | Gustavo |
| 2 | Quem conta | Consultoria com plano liberado, ativa ou inadimplente; teste grátis, bloqueada e cancelada ficam de fora | Sessão (confirmar ao ligar) |

## Passos
- [ ] 1. Rota `GET /publico/numeros` com cache e limite — commit/run: —
- [ ] 2. Revisão independente — —
- [ ] 3. Ligar: repassar as variáveis no servidor, listar as contas internas a excluir e decidir se precisa de um mínimo de consultorias ou de número arredondado (com poucas, o total revela o tamanho de cada uma) — —

## Fora do escopo
- Qualquer outro número ou detalhe por consultoria.
