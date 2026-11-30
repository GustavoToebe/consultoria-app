# Lote 30/11 (madrugada) e receita do treino em Mobilidade e Dieta

Situação: Em andamento · Onde: branch `lote-30-11` · Atualizado: 30/11/2026

## Objetivo
Regra de largura das telas de configuração, redesenho do Prazo para assinar, índice "Nesta página", cor livre das tags e Planilha completa só visual; depois, levar a "receita do treino" a Mobilidade (fase A) e Dieta (fases A e B). A tela de montagem do treino não é tocada.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Cor da tag | hex `#RRGGBB` (V121 converte os 10 nomes) | Gustavo (lote 30/11) |
| 2 | Chip da tag | `MISTURA_DO_CHIP = 0.15`, texto preto/branco por contraste | Claude, a confirmar |
| 3 | Observação do item de mobilidade | campo opcional até 300, sem migration | Gustavo (receita do treino) |
| 4 | Item do menu "Abrir produto" na Suplementação | no lugar de "Abrir na biblioteca" (o botão abre o link do produto) | Claude, a confirmar |
| 5 | `LARGURA_DA_TABELA` dos complementos | 680 (era 720) | Claude, a confirmar na tela |

## Passos
- [x] 1. API: V121, `TagsDeAlunoService`, observação em `ConteudoMobilidade` — commit: —
- [x] 2. App: itens 0 a 4 do lote e Mobilidade/Dieta fases A e B — commit: —
- [x] 3. Verificações: tsc, lint, jest, `mvn verify`, e2e completa e dos editores, capturas — evidência: PR #116 com CI verde; e2e completa 4.281 passaram e 8 falhas intermitentes (passam isoladas); 164 capturas fora do git em `Documents\capturas\30-11\` (relatório e índice lá)
- [x] 4. Push no `main` com tudo verde — commit `bc39c824`, run 46376787780 (deploy verde); APK preview do mesmo commit: build EAS 2717d226

## Fora do escopo
- PDF da mobilidade não mostra a observação.
- Mobilidade, Termos e Ajuda ainda não usam `ui/IndiceDeSecoes`.
- "Baixar planilha de exemplo" na Planilha completa.

## O que ficou para trás
- Ver "Pendências soltas" no README.
