# Metodologia da consultoria — leitura e editor reorganizados

Situação: Feito, aguardando a CI · Onde: branch `metodologia-21-12` (app) · Atualizado: 21/12/2026 · Pedido do Gustavo (21/12)

## Onde entra

Bloco 11 da execução de 21/12 (Bloco 15 do roteiro). Mexe nos mesmos arquivos do Bloco 2 (`treinador/marca/CartaoMetodologia`, `MetodologiaEmLeitura`, `CartaoDoTipo`). **Premissa que não valeu (21/12):** rodou em paralelo ao Bloco 2, a partir da `origin/main` sem ele (base d5a706649); o conflito é esperado em `CartaoMetodologia` e `MetodologiaEmLeitura` (o `CartaoDoTipo` e o `ItemDaMetodologia` não foram tocados). Entrega pedida pelo Gustavo: branch, PR e merge na main quando a CI passar (sem force push).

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

- [x] M1. Regra pura em `dominio/leituraDaMetodologia.ts` (chips, nome repetido, tamanho das combinações, colunas fixas das listas e do Geral) com testes — feito no commit c26956dec (e o `geralPorColuna` no 5f8501f61); run da CI: pendente
- [x] M2. Tela de leitura e editor: itens na largura toda, chips, ícones, colunas pelo conteúdo (`ColunasDaMetodologia`), cartão Geral em grade (`GeralEmColunas`), "Sem rodapé" — feito nos commits 5f8501f61 e 43968cf36; run da CI: pendente
- [x] M3. Teste-guarda nas larguras pedidas (`e2e/metodologia-leitura.spec.ts`: 390, 1280, 1366, 1920, 2560 e 3440; vazio; editor) — feito no commit 62cca51b1; run da CI: pendente

## Resposta ao item 3 (origem do nome repetido)

O texto é **padrão do sistema**: `ConfiguracaoConsultoria.padrao()` na API (espelho em `app/src/dominio/metodologiaPadrao.ts`) começa as explicações por "Feeder set:", "Working set:" e "Muscle Round:", e o `ReceitasPadrao` copia esse texto para o modelo "Metodologia da consultoria" de cada consultoria na criação (e todo plano de treino copia a metodologia). No padrão os nomes são `FS`, `WS` e `Cluster`, então o prefixo é a sigla por extenso ("Feeder set:", "Working set:") ou um sinônimo ("Muscle Round:" no Cluster); a repetição aparece em toda consultoria que manteve o texto padrão e piora quando ela renomeou os itens. A correção é **só na exibição** (`explicacaoSemONome`, em `dominio/leituraDaMetodologia.ts`): tira o rótulo antes do ":" quando ele é o próprio nome do item ou o rótulo padrão do sistema para aquele código (sem diferença de caixa, acento e espaço), na leitura e no resumo do item recolhido do editor; o texto gravado não muda e o app do aluno e o PDF seguem mostrando o texto gravado. Mudar a fonte não alcançaria o que já está gravado e quebraria o `SIGLA_DO_EXTENSO` de `prescritoDaAtualizacao.ts` e os testes `metodologia.test.ts`, `MetodologiaTest.java` e `e2e/exercicio-aluno.spec.ts`, que leem esses prefixos. Decisão do Gustavo se quiser também reescrever o texto padrão.

## Decisões tomadas na execução (21/12)

- Faixas com "a" ("10 a 15 reps", "5% a 10% acima"), como no pedido; o selo do item recolhido do editor segue com travessão.
- "Acima da anterior" sem faixa (padrão) vira dois chips: "máquina 5% a 10% acima" e "livre 1% a 5% acima".
- Tamanho das combinações pelo `MINIMO_POR_GRUPO` do editor de treino ("2 exercícios", "3 exercícios", "4+ exercícios", "3+ exercícios · voltas").
- Geral: 3 colunas a partir de 360 px cada (1366 com o menu aberto fica em 2: arredondamento e rodapé juntos, instruções ao lado); a leitura mostra também a "Progressão automática" (o editor tem); instruções longas param em 3 linhas com "Ver tudo".
- Itens da leitura sem o teto de 72ch (pedido explícito; contraria a regra geral de texto corrido da 4.10).
- Editor: técnicas e combinações ganharam o ícone e as combinações o selo do tamanho (props opcionais `Icone`/`IconeDoSelo` no `ItemDaMetodologia`, commit 43968cf36). Não feito: chips no tipo de série recolhido (o cabeçalho é o `CartaoDoTipo` do Bloco 2; fica o selo da prescrição de sempre).
- Merge com a `origin/main` (Bloco 2, cores dos tipos de série) reconciliado em 21/12: a cor do tipo na leitura e no editor vem só de `ui/useCorDosTipos.doTipo(codigo, papel, cor)`; as colunas são as de `ColunasDaMetodologia` (as constantes `colunasDe`/`duasColunasCom` locais da main saíram); o `resumoDoTipo` da main dá lugar aos chips. Commit do merge e run da CI: pendentes.
