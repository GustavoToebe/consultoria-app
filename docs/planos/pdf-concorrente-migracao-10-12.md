# Plano 2 — Migração: a importação assistida lê os PDFs do concorrente (treino e dieta) — 10/12/2026

**Situação (10/12/2026):** passos 1 a 6 **feitos** no commit `0fb72a77` (borda laranja lida do arquivo, leitor de formato conhecido, roteador sem IA com "Lido por formato conhecido", linha do prompt) e a rota da dieta no commit `abbf814b` (ver "Entrega"). Decisões D4 "Agora", D5 e D6 como recomendadas. **Não verificado:** `mvn verify` (Docker), leitura em produção e superset num PDF real.

## Objetivo

O treinador que vem do maior concorrente chega com um PDF de treino e um de dieta por aluno, sempre no mesmo
formato (gerados por sistema, `jsPDF`). Solta até 20 de uma vez na importação assistida e tudo entra certo, em
rascunho, sem depender de a IA acertar. Já ligado, sem chave nova.

Os PDFs reais usados na análise ficam fora do git (nome de aluno e dieta: LGPD). Testes só com dados fictícios.

## Achado que decide o desenho (medido em 10/12)

Os dois PDFs dizem no topo que **a borda laranja agrupa** itens: no treino, superset; na dieta, **opções de
substituição ("escolha apenas um por refeição")**. Essa borda **não existe no texto** extraído. Sem ela, um almoço
com 13 linhas vira 13 alimentos somados, quando são 4 escolhas: a dieta sai errada.

A borda é desenho vetorial e **dá para ler do arquivo**: linhas com cor de traço RGB (1.0, 0.5, 0.2). Um grupo é
a sequência de linhas da tabela que têm o traço vertical laranja nas duas laterais (x da margem esquerda e da
direita), e um traço horizontal laranja separa um grupo do seguinte. Linha da tabela sem traço lateral está fora
de grupo. Conferido no PDF de dieta: 4 grupos no almoço (2, 3, 3 e 5 alimentos), 1 no café, 1 no lanche, 4 no
jantar, 1 na ceia, e os itens soltos corretos. O PDF de treino analisado não tinha superset: **conferir com um
que tenha** se o desenho é o mesmo.

Consequência: este formato tem de ser lido **do arquivo PDF**, não só do texto.

## Formato da dieta (exemplo fictício, como o texto sai)

```
Ficha de dieta
Para Fulano Fictício, em 23/11/2026
* Os alimentos agrupados com borda laranja são opções de substituição. Escolha apenas um deles por refeição.

Plano Exemplo 01
 A   Orientação alimentar
     Segunda · Terça · Quarta · Quinta · Sexta · Sábado · Domingo
Meta de água: 3 litros por dia
Café da manhã
 Alimento                    Quantidade
 Pão de forma                2 Fatia(s) média(s) (50 g)
 Cuscuz                      109 g
 Ovo                         3 Unidade(s) (150 g)
```

| No PDF | No app |
|---|---|
| `Ficha de dieta` + `Para <nome>, em <data>` | assinatura do formato; nome do aluno (origem `CONTEUDO`) |
| linha do nome do plano | título da dieta |
| `A` + dias da semana | variação por dia (`variacoes`); uma só com os 7 dias = sem variação |
| `Meta de água: N litros por dia` | `aguaLitros` |
| nome da refeição + tabela `Alimento / Quantidade` | refeição (sem horário) com uma opção |
| `109 g` / `200 ml` | quantidade e unidade |
| `2 Fatia(s) média(s) (50 g)` | quantidade 50 g; a medida caseira ("2 fatias médias") vai para a observação do item |
| grupo de borda laranja | ver D4 |

Kcal e macros: o PDF não traz; vêm da biblioteca ao ligar o alimento, como hoje. Nada inventado.

Formato do treino: [pdf-concorrente-formato-do-treino-10-12.md](pdf-concorrente-formato-do-treino-10-12.md).

## O que fazer

1. **Ler a borda no `ExtratorPdf`** (PDFBox 3.0.4, que a API já usa): além do texto, as linhas de traço laranja
   de cada página e a posição vertical de cada linha de texto. Saída: para cada linha de texto, o número do grupo
   (ou nenhum). Só é calculado quando o texto tem a assinatura de um dos dois formatos.
2. **Leitor de formato conhecido** (classe nova ao lado do `InterpretadorPorRegras`, por exemplo
   `LeitorDeFormatoConhecido`): com a assinatura, monta o treino (especificação do treino) ou a dieta (tabela
   acima) por regra fixa. Grupo no treino vira `Sessao.grupos` (2 = superset, 3 = tri-set, 4 ou mais = giant
   set, descanso depois do grupo vazio para o treinador preencher); grupo na dieta segue a D4.
3. **`RoteadorInterpretadorIa`:** arquivo com a assinatura é lido pelo leitor de formato conhecido, **sem chamar
   a IA**. Na tela o arquivo aparece como "Lido por formato conhecido" (motivo novo, não é falha). Sem a
   assinatura, tudo segue como hoje.
4. **Ligação de exercício e alimento:** a mesma de hoje (nome igual liga, dicionário, sugestões, "Aceitar todas").
5. **Juntar treino e dieta do mesmo aluno:** já existe (mesmo nome lido do conteúdo junta os grupos).
6. **Prompt da IA:** uma linha explicando "aquec, prep, válidas" e a borda laranja, para documento que não bate
   a assinatura inteira.

## Testes

- Unitários (sem Docker): extrator com um PDF fictício **gerado no próprio teste** com PDFBox (tabela, traços
  laranja), leitor de formato conhecido (treino e dieta), roteador (não chama a IA com a assinatura).
- `mvn verify` (Docker) antes de ir para a main.
- Conferência do Gustavo em produção: soltar um PDF real de treino e um de dieta do mesmo aluno; esperado: um
  aluno só, treino com as séries certas, dieta com as substituições agrupadas e o total do dia sem somar
  substitutos.

## Decisões para o Gustavo

- **D4, como guardar a substituição** (o nosso modelo tem "opções da refeição" inteira, não substituição por
  alimento; um almoço com 4 grupos daria 90 combinações de opção):
  - **Agora (recomendo):** o primeiro alimento do grupo é o item da dieta; os outros entram na observação do
    item ("Ou: Macarrão cozido 200 g · …", até 300 caracteres; se não couber, corta e avisa). O aluno vê logo
    abaixo do alimento. Os substitutos não entram no total, na lista de compras nem ficam ligados à biblioteca.
  - **Depois, plano próprio (mudança de estrutura):** "substituições" de verdade no item da dieta (lista de
    alimentos ligados à biblioteca, com quantidade; o total conta só o principal). Mexe no editor, na tela do
    aluno, no PDF, na lista de compras, no validador e em toda cópia de dieta. É o modelo do concorrente; vale
    fazer se a migração de dietas dele for frequente.
- **D5:** arquivo com a assinatura pula a IA mesmo com treino e dieta no mesmo PDF? (recomendo: sim)
- **D6:** superset lido da borda entra como grupo sem descanso preenchido (treinador completa), ou só como aviso?
  (recomendo: grupo, com a pendência de descanso que já existe)

## Entrega (10/12/2026)

| Passo | Commit | Evidência |
| --- | --- | --- |
| Treino por colagem (app) | `fcfea15d` | jest do domínio + `e2e/importar-treino-de-texto.spec.ts` |
| Leitura por formato conhecido na API (treino e dieta), superset pela borda laranja | `0fb72a77` | 166 testes unitários da API + `ArquiteturaTest` 23 |
| Rota `ler-dieta` + folha "Trazer dieta de PDF" | `abbf814b` | `LerDietaDePdfTest` 5, `dietaDePdf.test.ts` 5, `e2e/dieta-de-pdf.spec.ts` 4; jest completo 752/752; e2e vizinhos 185/185 |

**Não verificado:** `mvn verify` (precisa de Docker/Testcontainers), leitura em produção com PDF real, superset num PDF real (o desenho real da borda laranja pode fragmentar grupos se vier uma linha por linha), formato "Dias" de vários dias, significado do rótulo de variação ("Dieta A"), "Trazer treino de PDF" (opcional, não feito), guias em PDF da Ajuda não regerados.
