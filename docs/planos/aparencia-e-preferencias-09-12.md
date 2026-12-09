# Aparência e preferências: colunas até a base, linhas alinhadas e cor de ação personalizada

Situação: Em andamento · Onde: branch `front/marca-cor-fontes` (vai junto com a Marca, depois do lote da V143) · Atualizado: 09/12/2026

## Objetivo
Na tela Aparência e preferências do treinador (e na folha de Aparência do aluno, que usa o mesmo componente), as colunas
terminam na mesma linha, os controles encostam na borda direita do cartão, as grades ficam regulares e as prévias ocupam a
largura do bloco. A cor de ação ganha a opção "Personalizada", com o mesmo seletor da tag e da Marca.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Só visual e organização: nenhuma preferência muda de nome, valor ou lugar, exceto a cor personalizada | pedido de 09/12 | Gustavo |
| D2 | Cor de ação personalizada num campo novo da preferência do aparelho (`corDeAcaoPersonalizada`, hex ou nulo); o `corDeAcao` não muda. Sem API e sem migration (a V145 não foi usada) | Claude |
| D3 | A validação de contraste é a da cor de ação de sempre (`coresDaAcao`: o tom se ajusta até 4,5:1 no cartão do tema); o seletor mostra o tom ajustado e avisa quando ajustou | pedido de 09/12 / Claude |
| D4 | Colunas flex, com o peso medido de antes; o último cartão com conteúdo de cada coluna estica só depois de a distribuição estar decidida para a largura e as peças atuais | Claude |
| D5 | Sem teto de largura nas linhas (`LARGURA_UTIL_DA_LINHA` sai): o controle encosta na borda direita do cartão | pedido de 09/12 | Gustavo |
| D6 | Grades regulares (células da mesma largura) em Tamanho do texto, Cor de ação e Variações de tom; Tamanho do texto numa linha quando as cinco cabem | pedido de 09/12 | Gustavo |

## Passos
- [ ] 1. Preferência da cor personalizada e `coresDaAcao` com a base personalizada, com testes
- [ ] 2. "Personalizada" em cartão (`BotaoCorPersonalizada` forma `cartao`) na grade da cor de ação
- [ ] 3. Colunas até a base, linhas alinhadas, grades regulares e prévias na largura toda
- [ ] 4. e2e de Aparência e as duas rotas fora de `COLUNAS_PENDENTES`; guarda verde nas 5 resoluções

## Fora do escopo
- As outras 53 telas acusadas pela terceira medida: [sem-faixa-vazia-colunas-09-12.md](sem-faixa-vazia-colunas-09-12.md).
