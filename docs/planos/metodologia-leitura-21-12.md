# Metodologia da consultoria — leitura e editor reorganizados

Situação: Planejando · Onde: main (app) · Atualizado: 21/12/2026 · Pedido do Gustavo (21/12)

## Onde entra

Bloco 11 da execução de 21/12. Mexe nos mesmos arquivos do Bloco 2 (`treinador/marca/CartaoMetodologia`, `MetodologiaEmLeitura`, `CartaoDoTipo`), por isso roda **depois** do push do Bloco 2, em worktree nova a partir da `origin/main` com o Bloco 2 dentro. Entrega pedida pelo Gustavo: branch, PR e merge na main quando a CI passar (sem force push).

## Pedido (texto do Gustavo)

"Metodologia da consultoria" (Planejamento › Modelo, somente leitura): reorganizar as listas e o cartão Geral.

1. Itens usam a largura toda: Tipos de série, Técnicas e Combinações com a descrição na largura inteira (tirar o max-width do texto), sem área vazia à direita; texto ≥ 13 px, contraste de texto secundário.
2. Parâmetros em chips (Tipos de série): abaixo do nome, chips com ícone e algarismos tabulares no lugar do texto corrido (Aquecimento [10 a 15 reps]; Feeder set [3 reps] [85% da Working set]; Working set [3 a 6 reps] [1 RIR] [carga de trabalho]; Back off [6 a 8 reps] [85% da Working set]; Top set [6 a 8 reps] [5% a 10% acima] [até a falha]); dados que já existem no modelo; a faixa colorida à esquerda continua.
3. Texto sem repetir o nome: tirar o nome do item que se repete no começo da descrição ("Feeder set: …", "Working set: …", "Muscle Round: …" no Cluster). Só na exibição se o texto vier do modelo da consultoria; se for texto padrão do sistema, corrigir na fonte. **Dizer ao Gustavo qual dos dois é.**
4. Técnicas e Combinações: ícone pequeno à esquerda de cada item (estilo da lista com ícones); em Combinações, chip com o tamanho quando fizer sentido: Superset [2 exercícios], Tri-set [3], Giant set [4+], Circuito [3+ · voltas].
5. Colunas sem vazio: os três cartões com altura pelo próprio conteúdo, no mecanismo de colunas do app (gap fixo, sem espalhar, diferença só no fim da coluna). Telas médias 2 colunas; celular 1.
6. Cartão "Geral": Arredondar a sugestão de carga, Instruções do treino e Rodapé do PDF em grade de 3 colunas iguais nas telas largas (2 médias, 1 celular), sem vão no meio. Rodapé vazio: "Sem rodapé" em vez de "—".
7. Somente leitura = o próprio editor em modo leitura (regra de sempre): conferir que o editor da Metodologia tem a mesma organização; se não, aplicar o mesmo arranjo nos dois.

Testes: sem área vazia interna (> ~120 px) nos itens e no cartão Geral; chips com os valores certos; nome não repetido na descrição; cartões com altura pelo conteúdo; teste-guarda em 1280, 1366, 1920, 2560, 3440 e celular.

Regras do pedido: commits por caminho (nunca `git add -A`); nunca mudar asserção só para passar; sem capturas; nada sensível em log; `.env`, pasta do Asaas, `zz-*`, capturas e `app/assets/marca/play-*.png` fora dos commits; nada de biblioteca nova sem avisar; APK novo e VPS ficam com o Gustavo.

## Passos

- [ ] M1. Regra pura em `dominio/` (chips dos tipos de série a partir dos dados do modelo, tira o nome repetido da descrição, tamanho das combinações) com testes — commit/run: —
- [ ] M2. Tela de leitura e editor: itens na largura toda, chips, ícones, colunas pelo conteúdo, cartão Geral em grade, "Sem rodapé" — commit/run: —
- [ ] M3. Teste-guarda nas larguras pedidas — commit/run: —
