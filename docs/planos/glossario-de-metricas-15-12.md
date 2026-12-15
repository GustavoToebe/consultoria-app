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
| 1 | B1: componente `GlossarioDeMetricas` + jest | em andamento | |
| 2 | A: Interessados › Indicadores | pendente | |
| 3 | B2: Financeiro › Visão geral | pendente | |
| 4 | C: Números | pendente | |
| 5 | B3: outros blocos de definição | pendente | |
