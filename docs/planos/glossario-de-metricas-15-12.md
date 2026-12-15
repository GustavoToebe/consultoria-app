# Glossário de métricas e (i) dos cartões (pedido do Gustavo, 14/12)

Origem: três pedidos ligados, (A) Interessados › Indicadores, (B) componente de glossário + Financeiro › Visão geral
e (C) tela Números. Regra comum: **nenhum número, regra de contagem ou texto de definição muda**, só onde e como aparecem.
Base: `origin/main` `af58bc2e`, branch `front/glossario-de-metricas`.

## Decisões

- D1. **Uma peça só para a grade**: o glossário usa a `ui/ListaComIcones` (4.20: peça única). O item ganha `nome` (negrito) e
  `mais` (resto da definição, atrás de "ver mais"). Colunas `auto` pela área da tela, última linha dividindo a largura (`linhasDaGrade`).
- D2. `ui/GlossarioDeMetricas`: `Cartao recolhivel` controlado, **recolhido por padrão**, estado lembrado por bloco neste
  aparelho na preferência nova `glossariosAbertos` (lista de chaves abertas; mesmo normalizador e teto de `paineisRecolhidos`;
  as preferências sobrevivem ao "Sair"). Parte opcional "Períodos e limites dos dados".
- D3. "ver mais": `dominio/definicoes.dividirDefinicao` corta na primeira frase (`". "`); `primeira + ' ' + resto` é sempre o
  texto original (jest em todas as definições).
- D4. (i) nos cartões: prop `ajuda` do `CartaoDeIndicador` (`DicaDeTexto` ao lado do rótulo); nas tabelas, `aoLadoDoTitulo`
  do `Cartao`. Ligação cartão → definição por chave, nunca pelo rótulo.
- D5. Interessados: "Inscritos" não tem definição própria; o valor é o de Entradas, então o (i) usa o texto de Entradas.
  Recusadas e Desistências usam o mesmo texto ("Recusadas e desistências").
- D6. Números: as regras viram itens (termo: definição) sem mudar palavra; `REGRA_*` continuam iguais (montadas dos itens).
- D7. Cor do "N de M" da Equipe hoje: a mesma regra da barra de uso da Assinatura (sessão "Assinatura e faturas em página
  única"), importada, nunca copiada.

## Passos

| # | Parte | Situação | Commit |
| --- | --- | --- | --- |
| 1 | B1: componente `GlossarioDeMetricas` (+ `nome`/`mais` na `ListaComIcones`, `ajuda` no `CartaoDeIndicador`) e jest | feito | `390d236b` |
| 2 | A: Interessados › Indicadores (grupos, ⓘ, glossário no fim) | feito | `be17f975` |
| 3 | B2: Financeiro › Visão geral (ⓘ, glossário) e guarda sem faixa com o glossário aberto | feito | `11f3717e` |
| 4 | C: Números (glossário em linha própria, ⓘ, meses sem dado recolhidos, limite com a cor da barra de uso) | feito | `7fd811a9` (+ ajuste do `supervisao-da-equipe` e do AGENTS.md) |
| 5 | B3: outros blocos de definição | procurado: só havia esses três (Satisfação, Início e Avaliação física não têm bloco de definições de métricas) | — |

## Verificações (15/12)

- ✅ typecheck e eslint dos arquivos tocados; ✅ jest do componente, `definicoes`, `colunasDeInteressados`, `numeros`, `financeiro` e `ListaComIcones`.
- ✅ e2e: `interessados-glossario`, `interessados-indicadores`, `financeiro-glossario`, `financeiro` (visão geral), `ficha-rapida-fase3`, `interessados-crm` (indicadores), `numeros`, `supervisao-da-equipe` e `sem-faixa-vazia` de Interessados · Indicadores, Financeiro · Visão geral e Números, com o glossário fechado e aberto, nas 5 resoluções.
- Não conferido: celular nativo (Android/iOS), leitor de tela de verdade e o tema areia/alto contraste por captura (os tokens são os do tema; sem cor fixa nova).

## Pendências soltas

- O "Acima do limite"/"No limite" da Equipe hoje deu lugar ao chip "de N" na cor da barra de uso; o número continua dizendo se passou.
- A Ajuda (`ajuda/conteudo.ts`) não mudou: o texto dela continua certo ("Como contamos explica cada número"); não fala do ⓘ nem de que o bloco nasce recolhido.
