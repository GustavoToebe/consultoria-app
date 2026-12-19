# Substitutos do item da dieta: bloco alinhado e "Adicionar substituto" com seleção múltipla

Situação: Em andamento · Onde: branch `feat/substitutos-multiselect` · Atualizado: 18/12/2026

## Objetivo
O treinador lê e ajusta os substitutos de um alimento numa lista em colunas alinhadas (nome, quantidade, kcal, P/C/G, remover),
reordena arrastando e adiciona vários de uma vez na mesma folha do "Trocar alimento", agora com caixas de seleção.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Título do bloco | "Substitutos · N de 6" (`SUBSTITUTOS_MAXIMO`) | Gustavo |
| D2 | Colunas | nome + selo de origem · quantidade (campo com "g" dentro, 96 px) · kcal + "≈ mesmas calorias"/"diferença de +8 kcal" · P/C/G · ✕; nome em até 2 linhas (1 com o aviso de parecido), altura igual | Gustavo; larguras do executor-front |
| D3 | Lista estreita (< 620 px medidos na própria lista) | duas linhas por substituto: nome e ✕ em cima; quantidade, kcal e P/C/G embaixo, nas mesmas colunas | executor-front |
| D4 | Remover | sem confirmação, aviso "“X” removido dos substitutos." com Desfazer (volta na mesma posição, se ainda couber) | Gustavo |
| D5 | Reordenar | `useArrasteDaLista` (o mesmo dos alimentos da opção, com "Ordem alterada." e Desfazer) e, como alternativa sem arrastar (WCAG 2.5.7), a alça é um botão "Mover <nome>" que abre "Mover para cima/baixo" (`acoesDeMover`) | Gustavo; alternativa do executor-front |
| D6 | Parecido | mesmo alimento ou mesmo nome normalizado (sem acento, caixa e pontuação) que o item ("Parecido com o alimento original") ou que outro substituto ("Parecido com outro substituto"); o `/alimentos/similares` é da API e só vale para a biblioteca, fica de fora | executor-front |
| D7 | Folha "Adicionar substituto" | a mesma `FolhaAlimentos`: topo fixo e cartão do candidato do Trocar (cores ±10 g), "Limpar filtros" só na barra, caixa à esquerda, linha inteira marca, "Alimento atual"/"Já adicionado" desabilitados, limite desabilita o resto, rodapé "3 selecionados · cabem mais 2" + "Adicionar 3 substitutos", "Ordenar por" abre em "Mais parecido com o atual"; Escolher e Trocar seguem de escolha única | Gustavo |
| D8 | Quantidade de cada novo | `novoSubstituto` com o "Manter" escolhido (Calorias por padrão), na ordem em que foram marcados | Gustavo |
| D9 | "Quanto" e "Substitutos" lado a lado | só quando a coluna dos substitutos (2/5) cabe a linha única (620 px; corpo de ~1640 px); senão uma embaixo da outra. Medido: em 1920 o item tem ~900 px e a coluna lado a lado ficava com 323 px (duas linhas por substituto); empilhado, a lista tem a largura do item | executor-front (muda o lado a lado de 14/12 em 1920) |

## Passos
- [x] 1. Regras puras em `dominio/substitutos.ts` (título, vagas, impedimento do candidato, texto da seleção, rótulo do botão, adicionar vários, devolver, parecido) com jest — commit: — (sessão principal); verificado em 18/12: tsc, eslint, jest 618 suítes, e2e verdes
- [x] 2. Bloco `treinador/dieta/ListaDeSubstitutos.tsx` no `LinhaDoAlimento` — commit: — (sessão principal); verificado em 18/12: tsc, eslint, jest 618 suítes, e2e verdes
- [x] 3. Folha multi em `FolhaAlimentos` (+ `desabilitado` opcional na `FolhaDeEscolhaDaBiblioteca`) — commit: — (sessão principal); verificado em 18/12: tsc, eslint, jest 618 suítes, e2e verdes
- [x] 4. e2e `substitutos-multiselect.spec.ts` e ajuste dos specs vizinhos onde o comportamento mudou de propósito — commit: — (sessão principal); verificado em 18/12: tsc, eslint, jest 618 suítes, e2e verdes

## Fora do escopo
- Parecido pela busca de similares da API (só biblioteca).
- Tirar da seleção o que sai dos filtros (o "Escolher exercício" faz; aqui a seleção fica e o contador mostra).

## O que ficou para trás
- Nada visto em captura (dispensadas pelo Gustavo): contraste do aviso âmbar e do cinza da caixa desabilitada nos temas escuro/areia/contraste alto só pelos tokens.
- Arrastar por toque no aparelho (toque longo) não conferido; só o mouse na web (e2e).
