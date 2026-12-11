# Colar mobilidade (Docs / PDF)

Situação: Em andamento · Onde: branch `feat/colar-mobilidade-de-texto` · Atualizado: 11/12/2026

## Objetivo
O "Colar treino (Docs / PDF)" também na mobilidade (pedido do Gustavo, 11/12): o treinador cola o texto do PDF ou do Google
Docs, vê as seções e os itens entendidos e traz para o rascunho do editor de mobilidade (plano do aluno e modelo), com Desfazer.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde mora a leitura | `app/src/dominio/importarMobilidadeDeTexto.ts`, regra pura só no app; o texto nunca sai da tela (sem rota nova) | Pedido (padrão do Colar treino) |
| 2 | Biblioteca | A mobilidade não tem vínculo com a biblioteca (o item não tem `exercicioId`): o nome entra como está no texto, sem selo "Sem vínculo" | Executor, pelo modelo de dados |
| 3 | Vídeo | Link http(s) na linha do item ou na seguinte; só o https do YouTube (`videoValido`) vira o vídeo, outro link fica de fora com aviso (no campo travaria o salvar) | Executor, pela regra do editor |
| 4 | Trazer | Plano sem item preenchido (o novo é uma seção com um item em branco) é substituído; com item, as seções entram no fim. Limites da API (10 seções, 40 itens, título 80, nome e prescrição 120, observação 300) cortam com aviso | Executor (padrão do treino) |
| 5 | Folha | `treinador/mobilidade/FolhaColarMobilidade.tsx` à parte; a `FolhaImportarDeTexto` do treino não foi generalizada | Coordenador |
| 6 | Desfazer | Plano do aluno: a `BarraDesfazer` já existente e o histórico do editor; modelo (sem histórico): `BarraDesfazer` local acima das seções | Executor |

## Passos
- [x] 1. Regra pura e teste (`importarMobilidadeDeTexto.test.ts`) — commit/run: —
- [x] 2. Folha de prévia ("X seções · Y itens") e "Trazer para o editor" / "Adicionar ao plano" — commit/run: —
- [x] 3. Botão "Colar mobilidade (Docs / PDF)" ao lado de "Modelos" no plano do aluno (com `MOBILIDADE` e `TREINO_ALTERAR`) e na linha "Seções" do modelo (`MODELO_ALTERAR`); a linha das ações de `SecoesDeMobilidade` ganhou `maxWidth: '100%'` para quebrar no celular (390) — commit/run: —
- [x] 4. e2e `app/e2e/colar-mobilidade-de-texto.spec.ts` em 390 e 1280 — commit/run: —
- [ ] 5. Ajuda (`ajuda/conteudo.ts`), linha do `AGENTS.md` e entrada no `docs/planos/README.md` — integração da sessão principal

## Fora do escopo
- Atalho na Importação assistida (o do treino leva ao Planejamento com `?colar=1`): não pedido.
- Juntar nome quebrado em duas linhas pelo PDF (o Colar treino junta): aqui vira dois itens e o treinador confere na prévia.

## O que ficou para trás
- Conferir com um PDF/Docs real de mobilidade de um cliente.
- O endereço do e2e está em constantes (`ROTA_DO_PLANO`, `ROTA_DO_MODELO`): trocar quando o editor passar para `/:id/editar`.
