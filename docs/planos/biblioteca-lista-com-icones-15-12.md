# Biblioteca: lista com ícones nas abas

Situação: Em andamento · Onde: branch `front/biblioteca-lista-com-icones` · Atualizado: 15/12/2026

## Objetivo
As abas Exercícios, Alimentos (e a sub-aba Suplementos) e "Copiar do catálogo pronto" ganham o mesmo bloco de "Outros"
(`ui/ListaComIcones`: ícone + frase curta, sem título), embaixo do subtítulo de uma linha que já existe, com fatos do app
conferidos no código.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça e espaçamento | `ListaComIcones` com o padrão (1 coluna), primeiro filho do `Cartao`, como em "Outros" | Gustavo (pedido de 15/12) |
| D2 | "Os exercícios que você escolhe ao montar o treino." | Fora: repete o subtítulo da aba | sessão |
| D3 | "Valores por quantidade-base (100 g)" | Trocada: a base não é sempre 100 g (`baseQuantidade`/`baseUnidade`); a frase diz que a dieta segue a quantidade escrita, na proporção da base | sessão |
| D4 | Catálogo e Suplementos | Já tinham a lista com 2 itens (lote de 14/12): ganham os fatos que faltavam (o que é copiado, a cópia editável, não copia de novo; link e cupom, dose e horário) | sessão |

## Passos
- [ ] 1. Frases conferidas e aplicadas nas quatro listas — commit: —
- [ ] 2. e2e conferindo o bloco em cada aba e a guarda "sem faixa vazia" da Biblioteca — commit: —
- [ ] 3. PR, merge e deploy — run: —

## Fora do escopo
- "Outros" não muda.

## O que ficou para trás
- (nada ainda)
