# Exibição dos valores da dieta e nome de exibição do alimento (lote 2C)

Situação: Em andamento · Onde: branch `lote/dieta-kcal-nome` (sem commit) · Atualizado: 14/12/2026

## Objetivo
O treinador escolhe o que o aluno vê dos números da dieta (tudo, sem a kcal ou só alimentos e quantidades) e pode dar ao
item da biblioteca outro nome para o aluno, sem perder o vínculo com o alimento.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Modo de exibição dos valores | `ConteudoDieta.exibicaoValores`: `COMPLETO`, `SEM_KCAL` (macros e fibra ficam) ou `SO_QUANTIDADES`; nulo lê `COMPLETO`, sem migração do JSON; texto (não enum) para o valor desconhecido dar 422 `PLANO_INVALIDO`; o editor do treinador mostra tudo sempre | Pedido do lote 2C |
| D1a | O modo é preferência de exibição, não sigilo | A API do aluno continua enviando kcal, macros e fibra, e o pacote offline também; só a tela, a prévia e o PDF escondem. Motivo: a lista de compras usa `item.kcal` (estimativa do fator de cocção) e o lote precisa sair com OTA junto da API, sem rota nova. **A confirmar pelo Gustavo** | Coordenador, a confirmar |
| D2 | Nome de exibição | `Item.nome` é o nome mostrado (teto 160, `NOME_DO_ITEM_MAXIMO`); o item não guarda o nome da biblioteca, que o editor lê do alimento do `alimentoId` (`dominio/nomeDoAlimento.nomeDaBiblioteca`); renomear não recalcula kcal, macros nem fibra; a publicação recopia só fatores e grupo e guarda o nome como veio | Pedido do lote 2C |

## Passos
- [x] 1. API: `exibicaoValores` no `ConteudoDieta` (11º componente, levado por todo método que reconstrói o record), validação e teto do nome — commit/run: —
- [x] 2. App: modo na configuração do plano, tela do aluno, prévia, cartão do Início e PDF; "Alterar nome de exibição" e "Restaurar nome da biblioteca" — commit/run: —
- [x] 3. Correções da revisão: javadoc do `ConteudoDieta.Item.nome`, linha redundante em `dietaDaPrevia`, comentário da linha única por `alimentoId` na lista de compras, `AGENTS.md` — commit/run: —
- [ ] 4. Lista de compras estimar o fator pelo nome da biblioteca (pendência P4 abaixo) — commit/run: —
- [ ] 5. Publicar a API e o OTA juntos — commit/run: —

## Fora do escopo
- Esconder os números da resposta da API do aluno (ver D1a).

## O que ficou para trás
Pendências para o Gustavo (também em "Pendências soltas" do README quando o lote for integrado):
- P1. O PDF gerado pelo treinador segue o modo do plano (`treinador/gerarPdf.ts:54`, `documentoDieta` com o conteúdo normalizado), apesar do texto "aqui você vê tudo" do editor. Confirmar se o PDF do treinador deve mostrar tudo ou seguir o modo.
- P2. "Usar modelo" no app mantém o modo do plano em edição, mas no servidor criar plano a partir de modelo de dieta (receita) e "Aplicar ao aluno" levam o modo do modelo. Decidir qual vale.
- P3. "Restaurar nome da biblioteca" grava na hora quando vem do menu ⋯ da linha, e na folha do nome só preenche o campo (grava ao "Salvar nome"). Decidir se os dois caminhos devem se comportar igual.
- P4. A lista de compras (`dominio/listaDeCompras.ts`, `fatoresEmGramas` → `completarFatores`) estima pelo `item.nome` o fator que falta (a biblioteca pode ter só um dos dois, ex.: arroz cozido com FC nulo na V027). Com o nome de exibição, renomear "Arroz branco cozido" para "Arroz soltinho" muda o fator estimado e a quantidade a comprar. O item não guarda o nome da biblioteca, então corrigir pede decisão de contrato. Alternativas: (a) campo novo no `ConteudoDieta.Item` (ex. `nomeBiblioteca`) que a publicação sobrescreve como o grupo e a lista usa quando existe (contrato da API e `tipos.ts`); (b) a publicação gravar o fator estimado no lugar do nulo (regra nova, e a estimativa hoje só existe no app); (c) incluir o nome em `GET /alimentos/fatores`, o que conserta só o lado do treinador (prévia e PDF), não o do aluno.
- Dois itens com o mesmo `alimentoId` e nomes de exibição diferentes viram uma linha na lista de compras, com o nome do primeiro (mantido; comentário no código).
