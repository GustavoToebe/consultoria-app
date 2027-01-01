# Vídeo do exercício dentro do app

Situação: Em andamento · Onde: branch `video-no-treino` (sobre `perfil-de-resistencia`) · Atualizado: 30/12/2026

## Objetivo
O aluno vê o vídeo do YouTube dentro do treino, no celular, sem perder o ponto em que estava. Depois, o treinador envia vídeo próprio.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde o vídeo abre no celular | Folha por cima, com a mesma peça da tela larga (capa, "Assistir aqui", "Abrir no YouTube") | Claude, sobre o pedido do Saraiva |
| D2 | Sem rede | Aviso no toque, pela rede do aparelho (não pelo `online` do `AlunoProvider`); o botão fica | Claude |
| D3 | "Ver como o aluno" | Mesmo comportamento do aluno | Claude, a confirmar |

## Passos
- [ ] 1. PR 1: YouTube no treino e na coleta de avaliação — commit/run: —
- [ ] 2. PR 2: vídeo próprio do treinador (plano curto antes do código) — commit/run: —

## Fora do escopo
- `VideoDaMobilidade` continua decidindo o "sem internet" pelo `online` do `AlunoProvider`.

## O que ficou para trás
- (nada registrado)
