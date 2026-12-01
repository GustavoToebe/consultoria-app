# Dose da Suplementação e da Medicação na dieta do aluno

Situação: Entregue sem commit (aguarda o commit do lote) · Onde: branch rodada-apk-2-01-12 · Atualizado: 01/12/2026

## Objetivo
A dose é texto livre do treinador ("10.000 ui (2 caps de 5.000 ui)") e ficava espremida na caixinha à direita do nome,
quebrando em três linhas. Agora o aluno vê a dose principal curta em destaque ("10.000 UI") e o que estava no parêntese
do fim numa linha menor embaixo ("2 cápsulas de 5.000 UI"); se a dose não cabe ao lado do nome, ela desce para baixo dele.
Só apresentação: o que está gravado e a API não mudam, e o editor do treinador continua com o campo livre.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Separação | Só o par de parênteses que fecha o texto vira detalhe; desbalanceado, sem parênteses, parêntese fora do fim, só parênteses ou vazio = tudo na dose (`dominio/doseDoSuplemento.separarDose`) | Gustavo (pedido de 01/12) |
| D2 | Unidades na exibição | "ui" em qualquer caixa → "UI" (dose e detalhe); "cap"/"caps" → "cápsula"/"cápsulas" só no detalhe (singular só com 1); mg, g, mcg, ml e números intactos; palavra inteira | Gustavo (pedido de 01/12) |
| D3 | Layout | Linha que quebra: nome e bloco da dose (`flexShrink: 0`) lado a lado; sem espaço, a dose desce para baixo do nome; caixinha na largura do conteúdo; observação, cupom e link embaixo | Gustavo (pedido de 01/12) |
| D3a | "Alinhada" | A pílula fica sempre na borda direita (como a dos alimentos), também quando desce; o detalhe alinha à direita, embaixo dela. Alinhar à esquerda só quando desce exigiria medir (`onLayout`) | Executor-front |
| D3b | Frase longa | Dose principal com mais de 22 caracteres (`LIMITE_DA_CAIXINHA`) sai sem a caixinha, como texto forte na largura toda, porque a caixinha nunca quebra linha (`shortcut:` para o tamanho de texto EXTRA) | Executor-front |
| D4 | Leitor de tela | Uma frase "Nome, dose D, detalhe" (o que se vê fica escondido do leitor) | Gustavo (pedido de 01/12) |
| D5 | PDF da dieta | Gerador próprio (`pdf/pdfDieta.ts`, `celulaDaDose`): mesma regra pura (espaço entre número e unidade, "UI", detalhe numa linha suave embaixo da dose, "cápsulas" no detalhe), com `esc()` | Executor-front |

## Passos
- [x] 1. Regra pura `dominio/doseDoSuplemento.ts` e teste — commit/run: —
- [x] 2. `aluno/CartoesDosComplementos` (dieta do aluno, prévia do treinador e "Ver como o aluno") e PDF da dieta — commit/run: —
- [x] 3. E2e ajustados (`aluno-dieta-complementos`, `aluno-clareza`) e capturas antes/depois (`capturas-dose-suplementos-01-12.spec.ts`) — commit/run: —

## Fora do escopo
- O editor do treinador (campo "Dose prescrita" livre) e o Início do aluno (não mostra suplementos).

## O que ficou para trás
- (nada até agora)
