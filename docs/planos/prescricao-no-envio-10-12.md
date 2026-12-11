# Prescrição no envio: painel organizado (10/12)

Situação: Pronto no branch (sem commit) · Onde: branch `front/prescricao-no-envio` (base `origin/main` 410d63e9) · Atualizado: 11/12/2026

## Objetivo
O painel "Prescrição no envio" da revisão da atualização (treinador) deixa de ser uma parede de texto: abas com contagem,
treino por dia com séries em selos na cor do tipo, dieta e suplementos com a quantidade alinhada. Só visual e organização:
os dados, a versão do plano e o "Abrir no editor" não mudam; a regra "sem faixa vazia" continua valendo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Nome da aba "Outros" | "Medicação e ergogênicos": é o que a aba mostra (lista `ergogenicos` da dieta) e o nome do recurso nas Permissões | Gustavo (pedido) + conferido no código |
| D2 | Cor da aba ativa | a cor de ação do `ui/Abas` (índigo por padrão, troca em Ajustes), o padrão das abas do app; o vermelho é a marca e não pinta aba | conferido em `ui/Abas` e na skill do front |
| D3 | Totais da dieta | a kcal da opção A já é calculada no app (`somar`/`kcalComParcial`, "(parcial)" quando falta valor): vai no cabeçalho da refeição; o "Total do dia (opção A)" continua | executor-front |
| D4 | Rolagem | empilhado (celular e área estreita): nenhuma rolagem própria. Lado a lado: o apoio tem a altura da janela, então o painel precisa rolar por dentro; as abas e os atalhos dos dias grudam no topo da rolagem (`position: sticky`) | executor-front |
| D5 | Dias recolhíveis | nascem todos abertos (pedido do Gustavo), exceção à 4.8 do documento de design ("nasce fechada"); o estado não se guarda e volta a abrir tudo ao trocar de versão | Gustavo (pedido) |
| D6 | Dia de folga numa linha | `DESCANSO`, ou `DESCANSO_ATIVO` sem exercício ou só com cardio; descanso ativo com musculação continua bloco | executor-front |
| D7 | Contagem das abas | Treino: "N dias" (todas as sessões com dia fixo) ou "N treinos"; Dieta: "N refeições" (com variações por dia, "N variações"); Suplementos e Medicação: itens | executor-front |
| D8 | Texto do selo | o mesmo conteúdo do `descreverGrupo` (técnica, cardio, AMRAP, carga, esforço, observação), com o tipo da série por extenso no PC (lado a lado: o nome configurado, "Feeder set", "Working set", "Aquecimento") e abreviado no celular (empilhado: "FS"/"WS" pela sigla da metodologia padrão, o resto como no editor, `nomesDosTiposNoSelo`) e as faixas com travessão ("10–15", "85–90%"); o texto inteiro vai na dica e no nome acessível | executor-front; tipo por extenso/abreviado: Gustavo, 11/12 |
| D9 | Busca das duas prescrições | treino e dieta buscados ao abrir (antes, só o da aba aberta) para as abas mostrarem a contagem; erro fica por tipo | executor-front |
| D10 | Apoio não estica a página | lado a lado, o prescrito rola por dentro até a base da principal (mínimo 240): com a principal curta (3440×1440, poucas respostas) o apoio mais alto deixava 127 px de faixa vazia embaixo dela (guarda, terceira medida) | executor-front |
| D11 | "Abrir no editor" | `Botao` secundário pequeno com `router.push` (o `Botao` não tem `href`: perde o Ctrl+clique do link de antes) | Gustavo (pedido) |

## Passos
- [x] 1. Plano e linha no índice — commit/run: —
- [x] 2. Regra pura em `dominio/prescritoDaAtualizacao.ts` com teste (18 casos; 11/12 com o tipo por extenso/abreviado) — commit/run: —
- [x] 3. `ui/Abas`: aba `apagada` (opcional; nenhuma outra tela usa) — commit/run: —
- [x] 4. Painel (`treinador/revisao/PrescritoDaAtualizacao`, `TreinoDoPrescrito`) e rolagem em `app/treinador/atualizacoes/[id].tsx` — commit/run: —
- [x] 5. e2e `revisao-da-atualizacao.spec.ts` (38 casos; 11/12: +2 do FS/WS em 390 e 1280) e teste-guarda das duas rotas da Revisão nas 5 resoluções, menu aberto e recolhido — commit/run: — (local, 11/12)

## Fora do escopo
- Capturas de tela (dispensadas pelo Gustavo neste pedido).

## O que ficou para trás
- Só uma captura foi vista (a da falha do guarda em 3440×1440, antes do D10); o vão entre os atalhos e o primeiro dia foi reduzido depois e não foi revisto. Sem conferência a olho: quebra dos selos no apoio de 360 px, abas longas rolando, tema areia e contraste alto.
- Decidido pelo Gustavo em 11/12 (FS/WS): por extenso no PC, abreviado no celular ("FS", "WS"), nome inteiro na dica e no nome acessível; ver D8. Teste em `prescritoDaAtualizacao.test.ts` e no e2e `revisao-da-atualizacao.spec.ts` (390 e 1280). Branch `front/selo-fs-ws-e-decisoes`, sem commit.
- Sugestão para o design system: o "Total do dia" (`ui/ValoresDaDieta`) ainda escreve os números em mono (`numerico`); trocar é mudança da peça compartilhada.
- Atalho de dia só rola na web (a revisão do treinador é web); no app nativo o atalho não aparece.
