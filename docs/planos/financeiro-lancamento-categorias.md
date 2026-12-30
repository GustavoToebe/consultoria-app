# Financeiro: Novo lançamento e Categorias

Situação: Em andamento · Onde: branch `financeiro-lancamento-categorias` · Atualizado: 30/12/2026

## Objetivo
Registrar uma entrada, saída ou transferência sem sair da janela: cadastrar a conta no meio do caminho, ver o formulário inteiro no
monitor comum e não perder o que já foi digitado. Depois, cuidar das categorias numa janela só, com o uso de cada uma.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Dois PRs: A (Novo lançamento e Categorias) e B (Contas, tem migration) | Este plano é só o PR A | Gustavo, 30/12 |
| D2 | A regra da entrada não muda | Entrada é sempre "Já recebi"; a receber de aluno fica em Cobranças | Gustavo, 30/12 |
| D3 | Contorno de foco | Só com o teclado, corrigido na peça `ui/Escolha` | Gustavo, 30/12 |
| D4 | Tipo do lançamento | Na faixa fixa da folha, fora da rolagem, em qualquer altura | Execução, 30/12 |
| D5 | Trocar de tipo | Valor e descrição são os mesmos nos três tipos; voltar a um tipo devolve a categoria, a situação e o vencimento dele | Execução, 30/12 |

## Passos
- [ ] A1. Novo lançamento: conta nova no meio do lançamento, transferência com menos de duas contas, altura, entrada, foco e cursor em Descrição — commit/run: — (código pronto em 30/12, sem commit; `financeiro-novo-lancamento.spec.ts` sem falha em cinco repetições; e2e do financeiro com `folha-no-centro`, `folha-foco` e `escolha-teclado` 564 de 564)
- [ ] A2. Categorias: abas com contagem, criar e renomear na linha, uso do mês com atalho para o Extrato e "Desfazer" ao arquivar — commit/run: —

## Fora do escopo
- Contas (tipo primeiro, banco, logo, dados para receber): PR B, com plano próprio.

## O que ficou para trás
- A Ajuda mudou: antes do commit, rodar `node scripts/guias/gerar-ajuda-do-assistente.mjs` (escreve em `api/`); até lá `paraOAssistente.test.ts` falha.
- Teste instável fora desta frente: `agenda-calendario.spec.ts:815` falhou em 6 de 20 repetições (o pedido do mês chega antes do pedido do ano). Causa não investigada, nem conferido se já acontecia na `main`.
- (cada sobra também vai para "Pendências soltas" no README)
