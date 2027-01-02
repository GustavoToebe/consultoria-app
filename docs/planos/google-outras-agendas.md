# Google Agenda: outras agendas, só leitura

Situação: Na main, chave geral desligada até o Google aprovar; liberação por consultoria pela lista · Atualizado: 02/01/2027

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

## Aviso de privacidade

O texto já está no app: parágrafo "Ver meus outros compromissos" em `api/src/main/resources/termos/aviso-de-privacidade.md` (versão `2026-12-30`).
Conferido com o código em 02/01/2027. Nota para a próxima versão do aviso: o endereço da agenda principal também vai no link do evento até o
navegador do próprio dono da conta.

## Passos
- [ ] 1. Servidor (V616, rotas, testes com Google de mentira) — commit/run: —
- [x] 2. Telas (tela Google Agenda e Agenda), contrato em `api/tipos.ts` e `api/rotas.ts`, jest e e2e `google-outras-agendas` — commit/run: —
- [ ] 2b. Ajuda: o artigo "Google Agenda" passa a explicar a opção quando ela for liberada (`conteudo.ts` e o gerado `ajuda-do-assistente.json`), junto com o passo 3 — commit/run: —
- [x] 3. Aviso de privacidade (versão `2026-12-30`), antes de ligar para alguém de fora.
- [ ] 4. Ligar para a consultoria liberada (`TREINOS_GOOGLE_AGENDA_OUTRAS_CONSULTORIAS`; a API já lê o arquivo de variáveis inteiro), vídeo e verificação do Google.

## Fora do escopo
- Agendas de outra pessoa compartilhadas com quem conectou; criar ou mudar evento nelas; assistente de IA.

## O que ficou para trás
- Convite recusado aparece como os outros (não se pede a lista de convidados).
