# Google Agenda: outras agendas, só leitura

Situação: Em andamento (servidor e telas prontos no branch; faltam a revisão de segurança e os textos de privacidade) · Onde: branch `agenda-outras`, com a `main` de 31/12 (migration V616) · Atualizado: 31/12/2026

## Objetivo
Quem liga "Ver meus outros compromissos" vê na Agenda os eventos das agendas do Google que são dele, sem mudar nada nelas e sem
ninguém mais ver. Depende de `google-agenda.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Permissões | `calendar.calendarlist.readonly` e `calendar.events.owned.readonly`, pedidas só ao ligar, com `include_granted_scopes=true`; vale o concedido. Nomes conferidos na documentação do Google em 29/12 | especificação aprovada |
| D2 | Quem pode | `TREINOS_GOOGLE_AGENDA_OUTRAS_HABILITADO` (desligada) ou a lista `TREINOS_GOOGLE_AGENDA_OUTRAS_CONSULTORIAS`; lista vazia = ninguém; o servidor confere em toda rota e no pedido ao Google | Gustavo |
| D3 | Ligar | Só com a ida e volta conectada e na mesma conta do Google | Claude, a confirmar |
| D4 | Token | À parte do da ida e volta: desligar o apaga sem derrubar a sincronização. Nunca se revoga só ele (no Google a concessão é uma só) | Claude |
| D5 | O que se guarda | Token cifrado e o hash do id das escolhidas (o id da principal é o e-mail). Nome, cor e eventos vêm na hora, com memória de 60 s | Claude |
| D6 | Saiu da lista | O job apaga token e escolhas | Claude |
| D7 | Duas permissões | Conectar a agenda "Overtraining" é uma; a segunda só é pedida ao ligar "Ver meus outros compromissos", depois de uma frase que diz o que é lido, que é só leitura e que os alunos não veem. Falhou de qualquer jeito: a conexão fica, a opção desligada e um aviso | Gustavo |
| D8 | Desligar | Tira na hora da tela e da memória os nomes e os compromissos, sem desconectar | Gustavo |
| D9 | Na Agenda | Fora da busca, da contagem do Ano, do horário livre sugerido e do Início | Claude, a confirmar |

## Aviso de privacidade pronto, ainda desligado (pedido do Gustavo, 01/01)

Não está no app. Ao ligar a opção para alguém: aplicar em `api/src/main/resources/termos/aviso-de-privacidade.md` (seção 5, Google
Agenda), mudar `Termos.VERSAO` (todo mundo aceita de novo) e o site, e passar pelo advogado.

Trocar a frase "Quando for, ela passa a ler também a agenda "Overtraining", e somente ela: as outras agendas da pessoa não são
lidas." por:

> Quando for, ela passa a ler também a agenda "Overtraining". As outras agendas da pessoa só são lidas se ela ligar a opção abaixo.

Acrescentar depois desse parágrafo:

> **Ver meus outros compromissos (opcional, só a equipe).** Quem já conectou o Google pode ligar, à parte, a opção "Ver meus outros
> compromissos". Com ela, o Google pede duas permissões a mais, só de leitura: a lista das agendas da pessoa e os eventos das
> agendas que são dela. A plataforma mostra, na Agenda da própria pessoa, os eventos das agendas que ela escolher, com o título, a
> data, o horário, o nome da agenda e o link para abrir no Google. Nada neles é criado, mudado ou apagado. Só quem conectou vê: os
> alunos e o resto da equipe não veem. Os eventos são lidos na hora de mostrar, ficam na memória do servidor por até um minuto e não
> são gravados no banco de dados. Guardamos, de forma protegida, a autorização e um código que identifica cada agenda escolhida, sem
> o nome dela nem o e-mail. Eles não entram na busca, nos horários livres nem no assistente de inteligência artificial, e não são
> usados para propaganda nem para treinar modelos. Desligar a opção apaga essa autorização e tira os eventos da tela, sem
> desconectar a agenda "Overtraining"; de quem sai da equipe, a autorização e a escolha são apagadas automaticamente.
> [REVISAR COM ADVOGADO: leitura das agendas pessoais]

## Passos
- [ ] 1. Servidor (V616, rotas, testes com Google de mentira) — commit/run: —
- [x] 2. Telas (tela Google Agenda e Agenda), contrato em `api/tipos.ts` e `api/rotas.ts`, jest e e2e `google-outras-agendas` — commit/run: —
- [ ] 2b. Ajuda: o artigo "Google Agenda" passa a explicar a opção quando ela for liberada (`conteudo.ts` e o gerado `ajuda-do-assistente.json`), junto com o passo 3 — commit/run: —
- [ ] 3. Aviso de privacidade (texto pronto acima, desligado) e site, antes de ligar para alguém de fora — commit/run: —
- [ ] 4. Gustavo: variáveis na VPS (o compose da Central precisa repassar as duas), vídeo e verificação do Google — commit/run: —

## Fora do escopo
- Agendas de outra pessoa compartilhadas com quem conectou; criar ou mudar evento nelas; assistente de IA.

## O que ficou para trás
- Convite recusado aparece como os outros (não se pede a lista de convidados).
