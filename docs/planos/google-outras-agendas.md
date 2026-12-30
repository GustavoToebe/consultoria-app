# Google Agenda: outras agendas, só leitura

Situação: Em andamento (servidor pronto no disco, sem commit; telas e textos pendentes) · Onde: branch `agenda-outras`, empilhada em `agenda-google-barra` · Atualizado: 29/12/2026

## Objetivo
Quem liga "Mostrar minhas outras agendas" vê na Agenda os eventos das agendas do Google que são dele, sem mudar nada nelas e sem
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

## Passos
- [ ] 1. Servidor (V690 provisória, rotas, testes com Google de mentira) — commit/run: —
- [ ] 2. Telas (tela Google Agenda e Agenda), contrato em `api/tipos.ts` e `api/rotas.ts`, Ajuda — commit/run: —
- [ ] 3. Aviso de privacidade e site (outra frente), antes de ligar para alguém de fora — commit/run: —
- [ ] 4. Gustavo: variáveis na VPS (o compose da Central precisa repassar as duas), vídeo e verificação do Google — commit/run: —

## Fora do escopo
- Agendas de outra pessoa compartilhadas com quem conectou; criar ou mudar evento nelas; assistente de IA.

## O que ficou para trás
- Só uma conta real confirma que `events.owned.readonly` cobre toda agenda com `accessRole=owner` e que o token antigo segue restrito.
- Sem limite de pedidos próprio além da memória de 60 s por período.
- Convite recusado aparece como os outros (não se pede a lista de convidados).
