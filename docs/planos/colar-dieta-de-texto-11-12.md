# Colar dieta (Docs / PDF)

Situação: Em andamento · Onde: branch feat/colar-dieta-de-texto · Atualizado: 11/12/2026

## Objetivo
O mesmo "Colar treino (Docs / PDF)" no editor de dieta (pedido do Gustavo, 11/12: "quero que tenha isso na dieta"): o treinador cola o texto de um PDF, Google Docs, Word ou WhatsApp, vê o que foi entendido e traz as refeições para o rascunho, com Desfazer.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde lê | Só no app (`dominio/importarDietaDeTexto.ts`, regra pura); sem rota nova, o texto nunca sai da tela | Pedido (igual ao Colar treino) |
| 2 | Vínculo com a biblioteca | Só quando o nome é igual (sem acento, caixa, pontuação e o "s" do plural) a um ÚNICO alimento, com e sem o parêntese; dois iguais = sem vínculo. Ligado: kcal e macros pelo `recalcularItem`. Sem vínculo: nome do texto, manual, sem valor (o kcal escrito no texto não é usado) | Pedido (regra do "Trazer dieta de PDF") |
| 3 | Quantidade | Só g, ml e unidade escritas (kg e litro convertidos); medida caseira sem o peso vai para a observação do item e a quantidade fica vazia; "(50 g)" depois da medida vale | Pedido ("nunca invente quantidade") |
| 4 | Substituição | "Ou: …", a linha "ou" sozinha e "A 100 g ou B 120 g" (os dois lados com quantidade): o primeiro é o item, os outros vão na observação "Ou: …", sem somar | Pedido |
| 5 | Trazer | Plano sem alimento: substitui ("Trazer para o editor"); com alimento: acrescenta no fim da seção aberta ("Adicionar ao plano", até 12 refeições); texto com variações por dia num plano com alimento: troca as refeições ("Trocar as refeições do plano"). Orientações lidas entram no fim; água só onde o plano não tem. Sempre com Desfazer | Executor (padrão do Colar treino) |
| 6 | Onde fica o botão | Na linha "Refeições" do editor (ao lado de "Lista de compras"), no plano do aluno e no modelo de dieta; não no modelo de uma refeição; só com `DIETA_ALTERAR` / `MODELO_ALTERAR` | Pedido + executor |
| 7 | Partes que não são dieta | Cabeçalho do documento (antes da 1ª refeição) não aparece; suplementação, protocolo, acompanhamento de peso e macros do dia ficam de fora, com aviso, sem listar as linhas | Executor (LGPD: o texto colado traz dado do paciente) |

## Passos
- [x] 1. Regra pura `importarDietaDeTexto.ts` + teste com textos fictícios (formatos comuns, a "Ficha de dieta" e a "Sugestão de plano alimentar") — commit/run: —
- [x] 2. `FolhaColarDieta` (prévia "X refeições · Y alimentos · Z sem vínculo") e o caso `colar` em `FolhasDaDieta` — commit/run: —
- [x] 3. Botão "Colar dieta (Docs / PDF)" no `EditorDeDieta` — commit/run: —
- [x] 4. e2e `colar-dieta-de-texto.spec.ts` (390 e 1280, prévia, trazer, desfazer, modelo, sem permissão) — commit/run: —
- [ ] 5. Item da Ajuda e linha do AGENTS.md (a sessão principal integra) — commit/run: —

## Fora do escopo
- Usar o kcal/macros escritos no texto para os alimentos sem vínculo (decisão de regra pendente com o Gustavo).
- Ler a suplementação do texto para a aba Suplementação.
- Opções B, C… da refeição a partir do texto (tudo entra na opção A).

## O que ficou para trás
- A borda laranja da "Ficha de dieta" não vem no texto copiado: as substituições entram como itens e a folha avisa (o "Trazer dieta de PDF" lê a borda pelo arquivo).
