# Google Agenda: outras agendas, só leitura

Situação: Em andamento (servidor e telas prontos no branch; faltam a revisão de segurança e os textos de privacidade) · Onde: branch `agenda-outras`, empilhada em `agenda-google-barra` · Atualizado: 30/12/2026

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

## Passos
- [ ] 1. Servidor (V690 provisória, rotas, testes com Google de mentira) — commit/run: —
- [x] 2. Telas (tela Google Agenda e Agenda), contrato em `api/tipos.ts` e `api/rotas.ts`, jest e e2e `google-outras-agendas` — commit/run: —
- [x] 2b. Ajuda: o artigo "Google Agenda" explica a opção e diz que ela pode não estar disponível (`conteudo.ts` e o gerado `ajuda-do-assistente.json`); os PDFs dos guias saem no lote e os textos de privacidade ficam no passo 3 — commit/run: —
- [ ] 3. Aviso de privacidade e site (outra frente), antes de ligar para alguém de fora — commit/run: —
- [ ] 4. Gustavo: variáveis na VPS (o compose da Central precisa repassar as duas), vídeo e verificação do Google — commit/run: —

## Fora do escopo
- Agendas de outra pessoa compartilhadas com quem conectou; criar ou mudar evento nelas; assistente de IA.

## O que ficou para trás
- Desligar limpa só a aba usada; outra aba da mesma pessoa só limpa na próxima leitura (baixa).
- Balão aberto quando o acesso é retirado no Google mantém o título até fechar (baixa).
- Aviso de falha atrasado pode aparecer depois de trocar de conta sem recarregar; não leva título (baixa).
- Só uma conta real confirma que `events.owned.readonly` cobre toda agenda com `accessRole=owner` e que o token antigo segue restrito.
- O token de leitura só é revogado quando a pessoa desconecta e o Google responde. Nos outros caminhos (desligar a opção, saída
  da lista, acesso retirado, desconexão que o job conclui depois) ele só é apagado daqui. Conferir com conta real se revogar o da
  ida e volta derruba também os escopos de leitura.
- Convite recusado aparece como os outros (não se pede a lista de convidados).
