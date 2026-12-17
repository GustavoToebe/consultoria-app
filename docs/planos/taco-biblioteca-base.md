# TACO como biblioteca base, medidas caseiras e trocar alimento

Situação: Planejando (Fase 0 entregue, aguardando decisões do Gustavo) · Onde: nada alterado no código · Atualizado: 17/12/2026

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

## Pontos que mudam o desenho (decisões do Gustavo)
1. **Reaproveitar o catálogo existente ou criar base nova?** Já há ~591 itens importáveis; a V002 converte `Tr`/`NA` em 0 (a fase 1 pede null/traço). Proposta: migration nova aditiva que acrescenta ao `catalogo_alimento` o que falta (traço, sem dado = null, 4 itens `*` fora) e uma leitura direta da TACO na busca ("Duplicar para editar" cria cópia em `alimento` com selo "Baseado na TACO"), em vez de uma segunda tabela.
2. **Casar com os existentes**: listar correspondências por nome normalizado e diferenças antes de qualquer alteração (nenhum item nem dieta existente é tocado sem a lista aprovada).
3. **Carboidrato × fibra** e **kcal da TACO** (não passa pelo aviso âmbar de macros).
4. **Medidas**: a V155 guarda lista de medidas por alimento; a fase 2 pede medida padrão da `Conversao_Porcoes`, ajuste por consultoria e alternância g|medida no editor. Decidir se evolui o jsonb atual (recomendado) ou cria tabela.
5. **Trocar alimento mantendo equivalência**: reaproveitar a regra de `substitutos.ts` (macro dominante) e estender para escolher o nutriente (Calorias/C/P/G/Quantidade).

## Passos
- [x] 0. Levantamento e conferência da planilha — evidência: este arquivo
- [ ] 1. TACO como base de leitura + Duplicar para editar — aguardando decisão 1 a 3
- [ ] 2. Medidas caseiras — aguardando decisão 4
- [ ] 3. Trocar alimento mantendo equivalência — aguardando decisão 5

## Fora do escopo (até aprovar)
- Qualquer migration, importação ou alteração em itens e dietas existentes.
