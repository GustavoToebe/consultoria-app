# Telas largas e cores das tags (lote de 28/11)

Situação: Em produção desde 28/11 (commit `e520736e`, run 46174541030, `publicar` verde) · Onde: `main` · Atualizado: 28/11/2026

Fonte: pedido do Gustavo em 28/11/2026 (conversa), implementado por 11 agentes na pasta `consultoria-app-telas-largas`; os números vêm do código (regras puras em `app/src/dominio/`). Validade: vale enquanto esses arquivos não mudarem; antes de reutilizar um número, reler a regra.

## Objetivo
Telas largas sem faixa vazia: as colunas crescem até o máximo de cada uma e a sobra vira margem igual dos dois lados, com o cabeçalho e o corpo na mesma largura. No mesmo lote, as tags dos alunos passam a ter 10 cores com nome.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Medida | Os limites valem pela ÁREA do conteúdo (`useAreaDaTela().largura`, que muda com o menu aberto ou fechado), não pela janela (exceção: filtros do Escolher exercício, que é um modal, medem a janela) | Gustavo, 28/11 |
| D2 | Faixas globais | Compacta (< 1024), normal, larga (1600) e ultralarga (2400) não mudaram; cada tela ganhou o limite dela | Gustavo, 28/11 |
| D3 | Editores índice + editor + prévia | Bloco (cabeçalho, barra e colunas na mesma largura) com teto 2428 em Automática e 1800 em Limitada, sempre centralizado; índice 260, editor até 1400, prévia 440 a 720, vão 24 (`larguraDoBlocoComPrevia`) | Gustavo, 28/11 |
| D4 | Ajuda | Coluna de Perguntas frequentes (sanfona, 420 a 560, fixa) com área ≥ 1900; grade de assuntos auto-fill de 240 | Gustavo, 28/11 |
| D5 | Lembretes | Três prévias lado a lado com área ≥ 1880; coluna 1 de 480; prévias de 440 a 640 | Gustavo, 28/11 |
| D6 | Padrões do acompanhamento | 3 colunas com área ≥ 1440, 2 de 900 a 1439, 1 abaixo de 900; tetos 1320 (ciclo) e 2268 (bloco) | Gustavo, 28/11 |
| D7 | Cabeçalho do Financeiro | Igual em todas as abas | Gustavo, 28/11 |
| D8 | Tags | 422 `TAG_INVALIDA` mantido para cor fora da paleta; 10 cores (CINZA, VERMELHO, LARANJA, AMBAR, VERDE, VERDE_AGUA, CIANO, AZUL, ROXO, ROSA); INDIGO vira AZUL, VIOLETA vira ROXO e MAGENTA vira ROSA na V119; chip só com o texto, sem ícone | Gustavo, 28/11 |
| D9 | Prévia das séries | Só local (preferência no aparelho, sem API); a prévia abre ao lado a partir de 1360 na Automática e 1100 na Sempre aberta (antes 920) | Gustavo, 28/11 |
| D10 | Auditoria dos textos das fases | Entra: um evento por fase alterada (`TEXTO_DA_FASE_DO_CICLO_ALTERADO`), com quem, quando e qual fase, sem o texto; categoria CONFIGURACOES, fora dos atalhos | Gustavo, 28/11 |
| D11 | Índice dos Termos | Seção ativa = a última cujo título passou de 30% da altura da tela; o clique marca na hora; o fim da rolagem marca a última | Gustavo, 28/11 |
| D12 | Filtros do Escolher exercício | Painel ao lado a partir de 1440 de janela (efeito na hora), por cima de 1024 a 1439, etapa da folha abaixo de 1024; lembrança em `localStorage`; exceção à regra "sem folha Filtros com efeito na hora" | Gustavo, 28/11 |

## Passos
- [x] 1. Tags, API e app: `CorDeTag`, `V119__cores_das_tags_de_aluno.sql` (`ck_tag_aluno_cor` refeito com as 10), `TagsDeAlunoMigrationTest`, `TagsDeAlunoIntegrationTest`, totais 118; app `tema/tokens.ts` (`PALETA_DAS_TAGS`), `dominio/tagsDeAluno.ts`, `dominio/arranjoDasTags.ts` (lista até 1000, painel de 400 a 520), `treinador/tags/*` — commit `e520736e`, run 46174541030
- [x] 2. Editores com índice e prévia (questionário, 3 finalidades): `dominio/colunasDoEditor.ts` (`colunasComPrevia`, `larguraDoBlocoComPrevia`), `dominio/larguraDoConteudo.ts`, `treinador/plano/ColunasDoEditor.tsx`, `TelaDoEditor.tsx`, `questionarios/EditorQuestionario.tsx` — commit `e520736e`, run 46174541030
- [x] 3. Padrões do acompanhamento e auditoria dos textos das fases: `dominio/colunasDoAcompanhamento.ts`, `treinador/marca/FormAcompanhamento.tsx`, `CicloDasFases.tsx`, `PreviaDaFaseDaAluna.tsx`, `TelaPadroesDoAcompanhamento.tsx`; API `MarcaService.auditarFase`, `TextosDasFasesDoCicloAuditoriaIntegrationTest`, `categoriasDeAuditoria.ts`, `acoesAuditoria.ts` — commit `e520736e`, run 46174541030
- [x] 4. Contratos: `dominio/arranjoDosContratos.ts`, `treinador/contratos/TelaContratos.tsx`, `ComoFuncionaOContrato.tsx` (modelos até 1400 | prazo 400 a partir de 1280; campos em grade de 280; bloco 1832) — commit `e520736e`, run 46174541030
- [x] 5. Lembretes: `dominio/colunasDosLembretes.ts`, `treinador/financeiro/AbaLembretes.tsx`, `lembretes/PreviaDoEmail.tsx` — commit `e520736e`, run 46174541030
- [x] 6. Recebimento: `dominio/recebimento.ts`, `treinador/financeiro/ColunasDoRecebimento.tsx`, `BlocoDaForma.tsx`, `InfinitePayConfiguracao.tsx`, `IntegracoesExternas.tsx`, `PreviaDoRecebimento.tsx`, `SalvarDoRecebimento.tsx`, `AbaRecebimentoOnline.tsx`, `KiwifyConfiguracao.tsx` (formas 480 | integrações | prévia 400) — commit `e520736e`, run 46174541030
- [x] 7. Ajuda: `dominio/colunasDaAjuda.ts`, `ajuda/TelaAjuda.tsx`, `ColunaDasPerguntas.tsx`, `NavegacaoDaAjuda.tsx`, `PaginaInicialDaAjuda.tsx` — commit `e520736e`, run 46174541030
- [x] 8. Termos: `dominio/colunasDosTermos.ts` (limiares 924 e 1268, bloco 1488), `dominio/termos.ts` (`secaoAtiva`), `ui/TelaDosTermos.tsx`, `IndiceDosTermos.tsx`, `TextosDosTermos.tsx`, `LateralDosTermos.tsx` — commit `e520736e`, run 46174541030
- [x] 9. Prévia das séries: `dominio/lugarDaPrevia.ts`, `dominio/preferencias.ts` (`previaNoEditor`), `ui/PreferenciasDoApp.tsx`, `treinador/treino/EditorSeries.tsx`, `PreviaDaSerie.tsx`, `BotaoDaPreviaDaSerie.tsx`, `EditorDoGrupoDeSeries.tsx` — commit `e520736e`, run 46174541030
- [x] 10. Filtros do Escolher exercício: `dominio/painelDeFiltrosDaEscolha.ts`, `treinador/treino/PainelDeFiltrosDaEscolha.tsx`, `FolhaBiblioteca.tsx`, `ui/Folha.tsx`, `BarraDeFiltros.tsx`, `EtapaDeFiltros.tsx` — commit `e520736e`, run 46174541030
- [x] 11. Modelo de mobilidade na peça dos editores e cartão "Sobre": `dominio/colunasDaMobilidade.ts` (prévia a partir de 1440 de linha), `treinador/mobilidade/EditorDeMobilidade.tsx`, `SecoesDeMobilidade.tsx`, `ItemDeMobilidade.tsx` (itens 3 | 3 | 2), `SobreAMobilidade.tsx` (Nome 1/3 e Descrição 2/3; Orientações de 3 a 8 linhas), `planejamento/EditorModelo.tsx` (aviso do molde no cabeçalho), `plano/TopoModelo.tsx` — commit `e520736e`, run 46174541030
- [x] 12. Verificação: e2e completa (4.259 passaram, 1 intermitência antiga: `aluno-layout-treino.spec.ts` 3440, falha 2 de 12 também na base da leva 4), `mvn verify` (4.002 testes), typecheck, lint e jest; push único — commit `e520736e`, run 46174541030, `publicar` verde

## Telas com índice + editor + prévia
Peça compartilhada: `dominio/colunasDoEditor.colunasComPrevia` e `treinador/plano/ColunasDoEditor.LinhaComPrevia`.

| Tela | Arquivo | Usa a peça compartilhada? | Motivo |
| --- | --- | --- | --- |
| Questionário (Anamnese, Atualização e Inscrição) | `treinador/questionarios/EditorQuestionario.tsx` | Sim | Índice, editor e prévia ao vivo |
| Plano de mobilidade | `treinador/mobilidade/SecoesDeMobilidade.tsx` | Sim | Índice das seções, seção e prévia do aluno |
| Modelo de mobilidade | `treinador/planejamento/EditorModelo.tsx` + `SecoesDeMobilidade.tsx` | Sim | Mesma peça; "Sobre o modelo" é o primeiro item do índice |
| Ajuda | `ajuda/TelaAjuda.tsx` | Não | Não é editor; a 3ª coluna é Perguntas frequentes, não prévia |
| Treino | `treinador/treino/EditorDeTreino.tsx` | Não | Sem índice: lista | inspetor | resumo da sessão; a prévia da série mora dentro do inspetor |
| Dieta | `treinador/dieta/EditorDeDieta.tsx` | Não | Sem índice: lista | refeição | Total do dia (3ª coluna não é prévia) |
| Marca (`ComPrevia`) | `treinador/marca/` | Não | Prévia ao lado sem índice, com regra própria |
| Documentos | `treinador/documentos/` | Não | Galeria e editor com prévia do PDF, sem índice; regra própria |
| Importação | `treinador/importacao/` | Não | Etapas sem prévia do que o aluno vê |
| Configurações | `treinador/configuracoes/` | Não | Menu de 300 e o item aberto; sem índice e prévia por item |
| Ver como o aluno | folha "Ver como o aluno" | Não | Só leitura, sem editor nem índice |

## Fora do escopo
- Seletores antigos, painéis de filtro parciais, violações da regra 17, textos da Ajuda defasados, Bloco G e docs velhos: seguem em [fila-pos-01-12.md](fila-pos-01-12.md).
- Regra de negócio e chaves: nada mudou (só a paleta das tags, com migration, e a auditoria dos textos das fases).

## O que ficou para trás
(cada item também está em "Pendências soltas" do [README](README.md), origem "lote telas largas 28/11")
- Ajuda: a coluna de Perguntas frequentes nunca aparece com "Largura do conteúdo" Limitada (a `Tela` não expõe a área bruta); pedido a quem for dono da `Tela`/`ui/useAreaDaTela`.
- Lembretes: em área de 1600 a 1879 a prévia única (até 900) deixa margem dos dois lados.
- Padrões do acompanhamento: em 1280 de janela (área ~708) a tela fica em 1 coluna (o pedido era 2; não cabe com a coluna de 300 de Configurações).
- Prévia das séries: "Minimizar prévia" usa `title` nativo (sem dica no foco do teclado).
- Recebimento: título "Integrações externas" sem cartões quando a Kiwify responde 503 e a InfinitePay está desligada.
- Código sem uso a remover: `FaixaDoModelo` e `AVISO_DO_MODELO` (`treinador/plano/FaixaDoPlano.tsx`, teste `planoDoAluno.test.ts:33`); `maisUsadas` e `MINIMO_DE_MAIS_USADAS` (`dominio/listaDeTags.ts`).
- Termos: a Ajuda (`useTopicoVisivel`/`itemVisivel`) ainda usa a regra antiga de destaque.
- Modelo de mobilidade: o índice não fica fixo ao rolar e o item "Sobre o modelo" não tem realce de "à vista".
- Modelos de treino e dieta sem Descrição/Orientações no cartão "Sobre" (não há campo na API: `ConteudoRequest` só tem nome, conteúdo e versão).
- `TelaDaConsultoria.largura` pode servir a Marca e Contato.
- Design system (sugestões): `Tela` com teto acima de 1800 válido em Automática; `aria-expanded`, `aria-controls` e ref em `ui/Botao` e `ui/IconeBotao`; variante nomeada para `Folha.aoLado`; paleta das tags exposta por `useTema()`.
- `PUT` da marca sem `textosFasesCiclo` apaga as quatro fases (comportamento antigo; agora fica auditado).
- "Selecionar prontos" da importação: se a pessoa já mexeu na seleção, o aluno que fica pronto depois não entra marcado (decidido manter).
- Capturas em `capturas\28-11\telas-largas\` e o que só a tela mostra: quebra de chips na coluna de 360 dos Padrões; Vídeo e Imagem lado a lado no painel de 367 px; altura da coluna das perguntas da Ajuda; contraste nos temas claro, areia, escuro e alto contraste.
- Três relatórios antigos dos agentes (origem de Receita, editor de treino, regras de atenção) ficaram vazios e não puderam ser lidos.
