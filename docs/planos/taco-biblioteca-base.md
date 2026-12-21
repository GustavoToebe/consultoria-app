# TACO como biblioteca base, medidas caseiras e trocar alimento

Situação: três fases implementadas localmente · Atualizado: 17/12/2026

## Objetivo
Tabela TACO 4ª ed. como base única somente leitura para todas as consultorias, medida caseira por alimento (aluno que não pesa) e "Trocar alimento" mantendo calorias/macros (pedido do Saraiva).

## Fase 0: o que existe hoje (levantamento, sem mudança)
- **A TACO já está no app** como `catalogo_alimento` (V002, gerada por `scripts/catalogo/gerar_taco.py` de `dados/fontes/taco/Taco-4a-Edicao.xlsx`; fibra na V089): ~591 itens por 100 g, com `grupo`, `codigo_fonte` (Nº TACO), `tracos` e `nome_busca`. É catálogo público global: o treinador **importa** para `alimento` (biblioteca da consultoria, `origem=CATALOGO`) em `/alimentos/importar-catalogo`; não é uma base de leitura direta nem tem "Duplicar para editar".
- `alimento`: por consultoria (`@TenantId`), base `base_quantidade` + `base_unidade` (g, ml, un), kcal/proteína/carboidrato/gordura/fibra nulos = "—", `grupo` texto livre, sem campo cru/cozido (o estado vem do nome TACO e dos fatores `fator_correcao`/`fator_coccao`, V011, usados na lista de compras). Dieta guarda snapshot do item (macros, fibra, fatores, grupo) e `alimentoId`/`nomeBiblioteca` na publicação.
- **Carboidrato do app não inclui fibra**: a fibra é campo separado, fora da kcal. Na TACO o carboidrato é "por diferença" e inclui a fibra; kcal da TACO usa fatores próprios, então a kcal do app (P×4+C×4+G×9) não bate com a da TACO. Decisão pendente abaixo.
- **Medidas caseiras já existem** (V155, `medidas_caseiras jsonb` em `alimento` e `catalogo_alimento`; `dominio/medidaCaseira.ts`, `FolhaMedidaCaseira`, aluno vê "4 colheres de sopa (100 g)"; curadoria à mão de ~32 alimentos). **Substitutos também** (`dominio/substitutos.ts`: até 6 por item, quantidade equivalente pelo macro dominante, arredondada a 5 g/0,5 un). **"Trocar alimento"** (`dominio/dieta.ts` `trocarAlimento`) mantém quantidade e zera macros manuais; ainda não mantém caloria/macro.
- "Criar na montagem" (V160, em produção desde 17/12) já checa duplicado entre os similares da biblioteca da consultoria (não contra a TACO).

## Conferência da planilha (zz-dados/TACO_4a_Edicao_Porcoes_Convertidas.xlsx × brolesi/taco)
- 597 alimentos, 15 grupos oficiais; 593 importáveis (4 com `*`: nº 450, 457, 458 e 591, sem kcal).
- Valores por 100 g batem com o CSV do brolesi em energia, proteína, lipídeos, carboidrato, fibra e sódio. Únicas diferenças: `Tr` (o brolesi grava 0,00001; aqui seria 0 com marca de traço) e o nº 540, cujo nome na planilha é "L" (o CSV diz "Feijoada").
- Vazios: fibra 227 (sem dado), carboidrato 11, proteína 11, sódio 8, lipídeos 3. `Tr`: sódio 64, lipídeos 30, fibra 7, proteína 6.
- Medida padrão e peso da porção por alimento: aba `Conversao_Porcoes` (colunas D e E).

## Decisões do Gustavo (17/12/2026) e execução

1. **Evoluir o catálogo (V002)** com migration aditiva e **leitura direta** (base única, só leitura, todas as consultorias). Quem já importou mantém as cópias ("Baseado na TACO"); na busca a cópia da consultoria esconde o original (a API filtra por nome, `naBiblioteca=false`); "Duplicar para editar" = a importação, que cria a cópia; consultoria nova lê direto, sem importar. O item da dieta guarda `alimentoId` = id do item do catálogo; a publicação e `/alimentos/fatores` resolvem o id nos dois lugares (alimento da consultoria primeiro).
2. **Carboidrato e kcal como na tabela.** Conferido: a V002 gravou o carboidrato **da tabela oficial (por diferença, com a fibra incluída)**, sem subtrair nada, e a kcal da TACO como está (a importação copia a kcal do catálogo, não recalcula). Mesmo critério, então nenhum total muda. Fibra continua à parte. Nota na lista "Como funciona o catálogo": "Alimentos da TACO: carboidrato e calorias como na tabela oficial (o carboidrato inclui a fibra)". Sem aviso de "calorias não batem" em item da TACO.
3. **Tr/NA.** `Tr` = 0 com a marca em `tracos` (a V002/V089 já faziam); `NA`/vazio = `NULL` (a V002/V089 gravavam 0 sem marca: a V161 corrige só no catálogo; as cópias já importadas e as dietas não são tocadas). Nas dietas só muda a exibição ("Sem dado de fibra em N itens").
4. **Medidas (PR 2):** evoluir o jsonb da V155; medida padrão da `Conversao_Porcoes` como padrão, mantendo as existentes; ajuste/acréscimo guardado por consultoria.
5. **Troca (PR 3):** estender a regra de `substitutos.ts` ao seletor "Manter: Calorias | Carboidrato | Proteína | Gordura | Quantidade".

Um PR por fase: **PR 1 = catálogo + marcadores (1+3)** → PR 2 = medidas → PR 3 = troca. Cada um espera o "PUSH AUTORIZADO".

### PR 1: catálogo e marcadores
- Reconciliação: a V002 tem 591; a planilha tem 597, 4 com `*` (450, 457, 458, 591) = 593 importáveis. Faltavam o **472 (Cana, aguardente: só a kcal tem valor)** e o **540, cujo nome na planilha é "L" e corrigimos para "Feijoada"** (CSV do brolesi). A V161 os insere.
- V161 (gerada por `scripts/catalogo/gerar_taco.py`; V002 e V089 não mudam): `kcal` passa a aceitar nulo, coluna `sodio` (mg), NA/vazio → NULL, inserção dos dois itens.
- Fonte da V161: planilha `dados/fontes/taco/Taco-4a-Edicao.xlsx`. As medidas do PR 2 usam a planilha de porções fornecida à parte.

## Passos
- [x] 0. Levantamento e conferência da planilha — evidência: este arquivo
- [x] 1+3. Catálogo de leitura direta e marcadores Tr/NA (PR 1) — `f12a999e0`, `68001337b` e `3f1649c18`.
- [x] 4. Medidas caseiras (PR 2) — `b130f9786` e `afd3f330b`.
- [x] 5. Trocar alimento mantendo equivalência (PR 3) — seletor “Manter” no editor de dieta.

## Fora do escopo
- Qualquer alteração em itens da biblioteca, cópias já importadas e dietas existentes.

### PR 2 · Medidas caseiras

- A V162 usa as colunas D e E da aba `Conversao_Porcoes` da planilha `TACO_4a_Edicao_Porcoes_Convertidas.xlsx`. O gerador confere o código e o nome publicado de cada um dos 593 itens. A migration registra o SHA-256 da fonte.
- A medida padrão preserva o peso da porção fornecida. Para rótulos compostos, o seletor conserva a descrição original. A curadoria da V155 segue disponível.
- Com `BIBLIOTECA_ALTERAR`, a folha de medidas pode ajustar, acrescentar, remover e restaurar as medidas da base. A lista ajustada fica isolada por consultoria em `catalogo_alimento_medidas`. O UUID da versão evita sobrescrever ajustes feitos em outra sessão.
- A dieta usa a medida quando o treinador a confirma. As novas duplicações recebem as medidas vigentes e o plano guarda a medida escolhida no próprio conteúdo.

### PR 3 · Trocar alimento

- A folha “Trocar alimento” oferece Calorias, Carboidrato, Proteína, Gordura e Quantidade. Calorias é o padrão para um item com esse valor informado. A última escolha fica na sessão do treinador.
- A prévia usa a quantidade arredondada que será gravada. Para g e ml, o passo é 1 abaixo de 50 e 5 acima. Para unidades e medidas caseiras, o passo é ½. O candidato sem o valor necessário fica indisponível naquele critério.
- A troca mantém a posição, o identificador do item, as observações e os substitutos que ainda forem diferentes do novo alimento. Uma medida caseira só é reaproveitada se o novo alimento tiver a mesma medida.
