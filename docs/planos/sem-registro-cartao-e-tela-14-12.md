# Cartão e tela "Sem registro" (pedidos A e B do Gustavo, 14/12)

Situação: Em andamento · Onde: branch `claude/hungry-golick-ac509d` · Atualizado: 15/12/2026

## Objetivo
Os alunos que pararam de registrar treino ganham um cartão próprio no Início (antes, um quadro dentro de "Treinos" com a lista
pendurada) e uma tela própria no menu (Acompanhamento › Sem registro), com o mesmo número em todo lugar.

## Levantamento (14/12, base `ad8ca710`)
- Regra antiga (`PainelService.painel`): aluno ativo do escopo Todos/Meus, com acesso ao app (`usuario_id`), cujo último registro de
  série é nulo ou anterior a hoje − N (Brasília). Pausado, sem plano e pasta vencida contavam.
- N é a preferência do aparelho `diasSemRegistro` (3, 7, 14 ou 30; padrão 7). Não é da consultoria.
- "Aviso para quem sumiu" (`reengajamento_aviso`): regra própria (dias 3/7/14 da configuração, só quem já registrou, pasta
  vigente e push); a lista mostra a data do aviso do sumiço atual.
- Detalhe: nota `sem-registro-levantamento.md` da pasta de notas da sessão de coordenação.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Ordem | Mais dias sem registro primeiro (empate pelo nome), no cartão, na tela e no `/painel` | sessão |
| D2 | Faixas de gravidade | Fixas em 7 e 14 dias, a primeira começando no N: com N = 3, "4 a 6", "7 a 13" e "14 dias ou mais" (âmbar, laranja e vermelho do tema). A regra é "mais de N dias", então a primeira faixa começa em N + 1 | Gustavo (C), 14/12 |
| D3 | Posição do bloco novo | Primeiro da grade no padrão; quem já salvou uma ordem no "Editar" o recebe no fim da ordem salva (a ordem dela não muda) | sessão |
| D4 | API | Rota nova `GET /painel/sem-registro?meus=&dias=` (lista inteira, sessão do último treino, telefone, pasta, responsável, tags, voltaram, avisos dos 7 dias, texto do aviso) e `semRegistro` em `GET /painel/contadores-menu?meus=&dias=`; mesmas permissões do cartão Treinos (`PAINEL_VER` + `REGISTRO_LER` + `ALUNO_LER`) | Gustavo (A), 14/12 |
| D5 | Texto do WhatsApp | O do "Aviso para quem sumiu" (configuração de reengajamento, ou o padrão), com `{consultoria}` trocado no servidor e `{primeiro_nome}` no app | Gustavo (A), 14/12 |
| D6 | Quem nunca registrou | Conta os dias desde o primeiro treino publicado (`plano_treino_versao.publicado_em`) e entra na mesma ordem; a linha diz "Nunca registrou · plano desde dd/mm". Sem treino publicado, não entra (vale em todo lugar: cartão, Treinos, tela, menu e Próximo passo). A data de publicação é `NOT NULL`, então nenhum aluno cai na data de cadastro | Gustavo, 14/12 |
| D7 | "Marcar como acompanhado" | Não fazer agora | Gustavo, 14/12 |

## Passos
- [x] 1. API: `SemRegistroService` (regra única, ordem por dias, plano desde, voltaram), rota da tela e contador do menu — commit: (este lote)
- [x] 2. App: bloco "Sem registro" no Início (número, regra, faixas em chips, lista, WhatsApp, aviso enviado, ficha, vazio, Editar) — commit: (este lote)
- [x] 3. App: o quadro do cartão Treinos vira atalho para a tela e a lista sai dele — commit: (este lote)
- [x] 4. App: tela `/treinador/sem-registro` (números que filtram, tabela/cartões, ordem e filtros, lote com WhatsApp um por vez e exportar, "Voltaram a registrar") e o item do menu com o número — commit: (este lote)

## Fora do escopo
- "Marcar como acompanhado" (D7).

## O que ficou para trás
- Os testes de integração da API não rodaram na máquina (Docker sem resposta): ficam com a CI do PR.
- `SemRegistroService.tela` busca a pasta vigente aluno a aluno (`shortcut:` no código).
