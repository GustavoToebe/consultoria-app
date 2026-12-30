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
| D6 | Uso buscado ao abrir a janela e a cada mudança | Lançamento, baixa e estorno são feitos com a janela fechada; o "Desfazer" do pagamento dura 10 s e alcança a janela aberta, por isso ela e o Extrato buscam de novo | Execução, 30/12 |
| D7 | Grupo da categoria | A tela só cria no grupo da aba e renomeia; mudar o grupo de uma não usada (existia na janela antiga) saiu: arquivar e criar na aba certa | Execução, 30/12, a confirmar |

## Passos
- [x] A1. Novo lançamento: conta nova no meio do lançamento, transferência com menos de duas contas, altura, entrada, foco e cursor em Descrição — commit `fe2c06469` (`financeiro-novo-lancamento.spec.ts` sem falha em cinco repetições; e2e do financeiro com `folha-no-centro`, `folha-foco` e `escolha-teclado` 564 de 564)
- [ ] A2. Categorias: abas com contagem, criar e renomear na linha, uso do mês com atalho para o Extrato e "Desfazer" ao arquivar — commit/run: — (30/12, commit local; revisão independente sem bloqueio; `financeiro-categorias.spec.ts`, 16 casos sem falha em cinco repetições; e2e do financeiro com `folha-no-centro`, `esc-fecha-a-folha` e `filtros-do-endereco` 588 sem falha e 8 pulados, antes do ajuste do "Desfazer"; depois dele, Movimentações, Novo lançamento e tela larga 67 de 67; capturas em 390, 1366 e 1920 no claro e no escuro, e em 390 e 1366 no areia e no contraste alto)

## Fora do escopo
- Contas (tipo primeiro, banco, logo, dados para receber): PR B, com plano próprio.

## O que ficou para trás
- Teste instável fora desta frente: `agenda-calendario.spec.ts:815` (o pedido do mês chega antes do pedido do ano). Já falhava na `main`: em 60 repetições por versão, 4 falhas na `main` (`098686775`) e 8 com o A1, com a mesma mensagem; a amostra não diz se o A1 piorou. Causa não investigada.
- Revisão (30/12), para o PR B: "Criar conta" repetido depois de queda de rede cria duas contas (`POST /financeiro/contas` sem `pedidoId`); na parte Contas, se a busca também falhar depois do erro, a folha de transferência some com o `pedidoId` (`ContasDoFinanceiro.tsx`) e refazer grava duas.
- (cada sobra também vai para "Pendências soltas" no README)
