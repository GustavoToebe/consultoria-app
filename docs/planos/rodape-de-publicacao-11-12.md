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
