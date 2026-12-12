# Rodapé de publicação da folha da Pasta

Situação: Em andamento · Onde: branch front/rodape-de-publicacao · Atualizado: 11/12/2026

## Objetivo
O rodapé "Publicar alterações" da folha da Pasta vira uma barra de uma linha, centrada na vertical: contador, "Quando o
aluno vê", "Avisar o aluno" e o botão na ponta. Só visual e organização: nenhuma regra de publicação, agendamento ou aviso
muda.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Linha única no PC | `● N alterações ˅` · `Quando o aluno vê: [Agora | Agendar]` (data ao lado ou abaixo do seletor) · `Avisar o aluno [interruptor]` · botão primário na borda direita | Gustavo (pedido de 11/12) |
| 2 | Contador | Botão discreto sem caixa, ponto âmbar; abre a lista do que vai sair (a folha de sempre). Sem nada a publicar: "● Tudo publicado" (verde) e o botão desabilitado, sem as opções e sem repetir o motivo embaixo do botão (P5) | Gustavo; detalhe P5 do executor-front |
| 3 | ⓘ do contador | Era a ajuda geral (`AJUDA_DA_PUBLICACAO`), não a lista; foi para o texto de abertura da lista | executor-front (a condição do pedido não se aplicava) |
| 4 | ⓘ do aviso | Vira a dica do rótulo: `title` na web e descrição acessível do interruptor | Gustavo |
| 5 | Botão com Agendar | "Agendar publicação (N)" | Gustavo |
| 6 | Estreito | Abaixo de 880 px de rodapé: contador e opções na linha 1, botão na linha 2 na largura toda | Gustavo; limite do executor-front |
| 7 | Data | Continua só a data ("Liberar em"); hora não entra, porque mudaria a regra do agendamento | executor-front |

## Passos
- [x] 1. Textos em `dominio/` (`contagemDasAlteracoes`, `rotuloDoPublicarDaPasta` com o modo) e testes — commit: —
- [x] 2. Barra em `treinador/PublicarTudoDaPasta.tsx`; `CartaoPastas.tsx` passa a barra como `rodape` da `Folha` — commit: —
- [x] 3. e2e: folha-da-pasta (layout em 390, 900 e 1280; Tudo publicado; Agora × Agendar; Avisar), pasta-e-atualizacao e liberacao-de-plano ajustados ao pedido — commit: —

## Fora do escopo
- Hora no agendamento (a liberação é por dia).
- O ⓘ "Sobre esta tela" do topo da folha (fora do rodapé).

## Evidências (11/12, worktree sem commit, base origin/main 66e047e3)
- `tsc --noEmit` limpo; eslint dos arquivos tocados limpo; jest `folhaDaPasta` e `publicarPasta` 53/53.
- e2e (porta 8501, Chromium 1243 já instalado): folha-da-pasta, pasta-e-atualizacao, liberacao-de-plano e pasta-periodo,
  132/132 (390 e 1280; layout medido por `boundingBox`: centros a 2 px em 1280; em 390 e 900, botão na linha 2 na largura toda).
- Teste-guarda "sem faixa vazia" + início: 617 passaram, 55 puladas (as `excecao` da guarda), 0 falhas, 128 medições em cada
  resolução (1280, 1366, 1920, 2560, 3440). Rodou na build anterior ao último ajuste interno do rodapé (estimativa da largura antes
  da medida); a guarda não abre a folha (modal fica na exceção). As 4 specs do rodapé rodaram de novo na build final: 132/132.
- Revalidar se mudar: `ui/Folha`, `ui/LinhaDeAcoes` (`RodapeDeAcoes`), `ui/Escolha` ou `LARGURA_EDITOR`.

## O que ficou para trás
- Capturas dispensadas pelo Gustavo: temas claro, escuro e areia não foram vistos renderizados.
- O seletor Agora|Agendar tem 50 px (opção de 44 + trilha), não os 44 do botão: igualar exigiria opção abaixo do alvo de 44.
- No toque (celular), a dica do "Avisar o aluno" não aparece para quem enxerga (só leitor de tela).

## Ajustes de 11/12 (tarde)

Pedido do Gustavo (~16h15, Frente 1 de três): ao escolher "Agendar" o rodapé mudava de altura (o campo entrava sob o
seletor, "Quando o aluno vê:" e "Avisar o aluno quando liberar" quebravam em duas linhas). A barra não pode mudar de
altura nem empurrar nada; e, na linha do plano, o selo ficava mais alto que o nome.

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 8 | Seletor Agora/Agendar sai da barra | Botão dividido `[Publicar alterações (N) \| ▾]`: a parte principal publica agora; o ▾ abre o menu "Publicar agora" e "Agendar…" (`treinador/BotaoDePublicarDaPasta.tsx`, Menu Button da APG como o `MenuDoBloco`) | Gustavo |
| 9 | "Agendar…" | Popover colado ao botão (aberto para cima, alinhado pela direita) com "Liberar em", a linha do que acontece e "Agendar publicação (N)"; no celular (< 768 px) a folha de baixo, para o teclado não cobrir o campo. Esc ou tocar fora fecham sem agendar | Gustavo; folha no celular do executor-front |
| 10 | O que o "Agendar publicação (N)" do popover faz | Valida a data (as mensagens de hoje: `erroDoCampo`) e a fixa na barra; quem publica é o botão principal, que passa a dizer o mesmo. Publicar direto do popover deixaria o selo e o ✕ do pedido sem uso | executor-front (leitura do pedido) |
| 11 | "Publicar agora" do menu | Publica na hora com o aviso escolhido; com uma data no selo, ignora a data (e a tira) | executor-front |
| 12 | Selo | O chip removível dos filtros aplicados (`BarraDeFiltros`): 44 px de altura, mínimo de 164 px, relógio + "Libera em 15/12" (o ano só fora do corrente) + ✕; tocar tira a data ("Tirar a data e publicar agora: Libera em 15/12"). Na barra estreita só "15/12" + ✕ e o botão principal sem ícone: com o texto inteiro, "Agendar publicação (N)" quebrava em 390 px | Gustavo; forma do executor-front |
| 13 | "Avisar o aluno" | Rótulo fixo; o sentido vai na dica: "Avisa ao publicar." / "Avisa quando liberar." + "O aviso só diz que há um plano novo." (`dicaDoAvisoDaPasta`). `rotuloDoAviso` do editor não mudou | Gustavo |
| 14 | Altura | Rótulos numa linha (`numberOfLines={1}`) e toda peça com 44 px: PC uma linha (contador e aviso à esquerda; selo e botão à direita), estreito (< 880 px de rodapé) duas linhas fixas (contador e aviso; selo e botão). Agendar só põe o selo no vão e troca o rótulo do botão. O limite de 880 px de rodapé ficou o de antes | Gustavo; limite do executor-front |
| 15 | Sem o que publicar ou botão travado com motivo | O ▾ sai (não há como publicar de nenhum jeito); o motivo continua colado sob o botão (P5) | executor-front |
| 16 | Linha do plano | O `ui/Selo` se prende ao topo (`alignSelf: flex-start`); em `CartaoPlanos` ele vai numa caixa que volta ao centro da linha. Vale para Treino, Dieta e Mobilidade (o mesmo componente); `ui/Selo` não mudou | Gustavo; onde, do executor-front |
| 17 | Anel do nome do plano | `scrollMarginTop/Bottom` de 8 px no link do nome (só web): com a barra nova, o foco do teclado em 390 px parava o nome na borda da rolagem e cortava 4 px do anel (e2e `pasta-e-atualizacao`, Frente 4 passo 2) | executor-front |

Nenhuma regra de publicação, agendamento ou aviso mudou: as mesmas chamadas (`POST /pastas/{id}/publicar`) e os mesmos
corpos (`corpoDaLiberacao`).

Limitações conhecidas: no PC a parte principal muda alguns px de largura entre "Publicar alterações (N)" e "Agendar
publicação (N)" (o ▾, o contador e o aviso não se mexem; o selo entra no vão). A altura fixa vale para Agora × Agendar:
com o botão desabilitado com motivo (422, "Atualizando os planos…" logo depois de publicar) o ▾ some e o motivo fica sob
o botão (P5), como antes. "Editar" e ⋯ da linha do plano não ganharam a folga de rolagem do nome (não testados).
Asserções que mudaram: a descrição do interruptor (o pedido mudou o texto da dica); o radio "Agora"/"Agendar" virou o ▾ e
o menu (caminho feliz, "Tudo publicado", 900 px e a liberação da pasta), conferindo o mesmo comportamento; o teste de
layout passou a medir altura e posição nos dois estados.

Evidências (11/12, worktree `folha-pasta-barra`, sem commit; base main + PR #247):
- `npx tsc --noEmit` 0; eslint dos 7 arquivos tocados 0.
- jest: `folhaDaPasta`, `publicarPasta`, `liberacaoDePlano` 72/72; `--findRelatedTests` dos 4 arquivos de tela/domínio
  22/22 (`folhaDaPasta`, `CartaoPlanos.guarda`, `CartaoPlanos.modo`).
- e2e (export `--clear` com `EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`, porta 8621, workers=2, 390 e 1280):
  `folha-da-pasta` + `pasta-e-atualizacao` 117/119, as 2 falhas (`agendar pelo menu` e `sem alterações`, 390 px) por
  tempo esgotado sob carga e verdes ao rodar de novo (4/4); `liberacao-de-plano` + `pasta-periodo` 29/29; build final
  (`maxWidth` 480) `folha-da-pasta` + guarda da Ficha 109/109.
- Teste-guarda sem faixa vazia (1280, 1366, 1920, 2560, 3440): `sem-faixa-vazia-inicio` inteiro e, do
  `sem-faixa-vazia`, Início, Treinos concluídos, Alunos (Grupos, Por atraso; Grupos 3440 estourou o tempo sob carga e
  passou sozinho) e todas as abas da Ficha verdes; o resto das
  rotas não rodou (a bateria de 756 casos não coube na sessão; nenhuma dessas rotas renderiza o que mudou). A Folha é
  exceção da guarda: ela não prova nada sobre a barra; quem prova é o teste de layout de `folha-da-pasta`.
- Capturas (claro, escuro, areia em 390 e 1280; agora, menu, popover com erro, agendado) no scratchpad da sessão, não
  duráveis: `C:/Users/gusta/AppData/Local/Temp/claude/f1298f1c15378ba4/049ff722-6fe2-4c75-8b8d-05132ad63f4e/scratchpad/capturas-f1/`.
