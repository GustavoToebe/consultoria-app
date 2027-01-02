# Agenda: criar no jeito do Google Agenda

Situação: Em andamento · Onde: branch `agenda-criar-parte-1` · Atualizado: 29/12/2026

## Objetivo
Criar pela Agenda em poucos toques: uma janela pequena, com o horário já sugerido e marcado na grade, e o resto em linhas que
abrem no próprio lugar. "Mais opções" abre a janela grande com tudo preenchido e o dia da pessoa ao lado. É a parte 1 (só app);
a parte 2 (ida e volta com o Google) segue em `google-agenda.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Menu "Criar" | Só ícone e nome | Gustavo |
| 2 | Janela dos dois itens do menu | A pequena, sempre no centro com o véu; ao lado do horário só por clique ou arraste na grade (mudado em 02/01/2027; antes, no Dia e na Semana, ao lado do horário sugerido). Do menu o tipo já vem escolhido: no PC, sem o seletor e com "Novo compromisso" ou "Novo evento pessoal" no título | Gustavo |
| 3 | Campos fora do topo | Linhas com ícone (horário e repetição; local e link; observação ou descrição; notificações; responsável ou agenda), que abrem no lugar; a que tem erro abre sozinha | Gustavo |
| 4 | Duração | Na lista do fim ("10:00 · 1 h"), no lugar dos botões; digitar continua valendo | Gustavo |
| 5 | "Mais opções" e "Editar" | A mesma janela grande, com o dia da pessoa à direita (sem ele com a janela do navegador abaixo de 1100 px) | Gustavo |
| 6 | Celular | Uma folha só, linhas que abrem e o Salvar fixo; sem "Mais opções" | Gustavo |
| 7 | Uma janela, três cascas | O `EditorDaAgenda` guarda os formulários acima da casca (cartão ao lado do horário, folha pequena, folha grande): trocar de casca não perde nada. A `CriacaoRapida` saiu | front |
| 8 | Data fora do período à vista | Pelo menu, a Agenda vai até o dia sugerido antes de abrir; mudar a data dentro da janela não mexe na grade | front |
| 9 | "Duplicar" | Continua abrindo a janela grande, já preenchida | front |
| 10 | Marca do novo item na grade da Agenda | Continua tracejada e neutra (regra do design), agora com o nome e o tipo | front |
| 11 | Textos de privacidade | Os de antes, mesmo onde a imagem aprovada mostra um mais curto (o pedido proíbe mudar) | Gustavo |
| 12 | Dia do responsável | Só o que `GET /agenda/compromissos` já devolve para quem cria; os eventos pessoais aparecem só quando o responsável é a própria pessoa. Para outro membro o rodapé diz "Nenhum compromisso neste horário", nunca "Horário livre" | front |

## Passos
- [ ] 1. Janela "Criar" (parte 1, só app) — commit/run: —

## Fora do escopo
- Ida e volta com o Google e os avisos curtos no título e no local: parte 2, em `google-agenda.md`.

## O que ficou para trás
- Nativo (Android e iOS) sem conferir em aparelho: a linha aberta não leva o foco ao campo (só na web) e o dia da pessoa, no tablet, só mostra (sem arrastar).
- A data continua digitável em DD/MM/AAAA, com o dia da semana ao lado, onde a imagem mostra "ter., 29 de dez. de 2026".
