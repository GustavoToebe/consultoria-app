# Aparência e preferências: colunas até a base, linhas alinhadas e cor de ação personalizada

Situação: Pronto (local, sem push) · Onde: branch `front/marca-cor-fontes` (vai junto com a Marca, depois do lote da V143) · Atualizado: 09/12/2026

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
| D6 | Grades regulares (células da mesma largura) em Tamanho do texto e Variações de tom; Tamanho do texto numa linha quando as cinco cabem. A Cor de ação (7 com a Personalizada) fica com linhas equilibradas na largura toda: a regular deixava um buraco de uma linha (~78 px) que o guarda acusa | pedido de 09/12 / Claude (Cor de ação) | Gustavo / Claude |

## Passos
- [x] 1. Preferência da cor personalizada e `coresDaAcao` com a base personalizada, com testes (86245091; jest de preferencias e tokens)
- [x] 2. "Personalizada" em cartão (`BotaoCorPersonalizada` forma `cartao`, `OpcaoCartao` com `ref` e `abreDialogo`) na grade da cor de ação
- [x] 3. Colunas até a base (`pecasQueEsticam`), linhas alinhadas (sem `LARGURA_UTIL_DA_LINHA`), grades regulares (`colunasDoTamanhoDoTexto`) e prévias na largura toda
- [x] 4. e2e de Aparência (persistência ao recarregar e Restaurar, com a personalizada; tema Areia) e as duas rotas fora de `COLUNAS_PENDENTES`; guarda verde nas 5 resoluções (Aparência ×3: 30/30; guarda inteiro: 582 passaram, 20 puladas, 0 falhas, 09/12, base 7a48a39a). Junto: dois e2e da Marca que ainda pediam a prévia fixa ao rolar (regra de 08/12) passaram a conferir a regra aprovada de 09/12 (prévia até a base da linha, sem grudar)

## Evidências (09/12, base 7a48a39a + vão de 16)
- e2e `aparencia-e-preferencias`: 27/27 (seis larguras × escuro, claro e areia; persistência e Restaurar em 390 e 1280; seletor da Personalizada na folha do aluno, com Esc).
- Tamanho do texto, largura medida da grade: 390 = 324 (2 + 2 + 1), 1280 = 434 (3 + 2), 1366 = 477 (3 + 2), 1920 = 754 (5), 2560 = 697 (5), 3440 = 977 (5). As cinco numa linha pedem 692 (5 × 132 + 4 × 8).
- Não conferido: nativo, capturas (dispensadas).

## Fora do escopo
- As outras 53 telas acusadas pela terceira medida: [sem-faixa-vazia-colunas-09-12.md](sem-faixa-vazia-colunas-09-12.md).
