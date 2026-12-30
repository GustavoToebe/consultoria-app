# Google Agenda na Agenda

Situação: Em andamento (pronto no disco, sem commit) · Onde: branch `agenda-google-barra` · Atualizado: 29/12/2026

## Objetivo
A conexão do Google Agenda só aparecia em Configurações e ninguém achava. A Agenda ganha uma linha junto das agendas, com a
situação, que abre a tela que já existe (`/treinador/google-agenda`). Depende da ida e volta de `google-agenda.md`, ainda fora da `main`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Onde fica | Logo abaixo de "Minhas agendas": na lateral (PC) e na folha "Agendas" (celular e tela estreita) | Gustavo |
| D2 | Texto | "Conectar", "Conectado" e "Precisa reconectar" (acesso retirado, agenda apagada ou falha no envio); "Desconectando" enquanto desliga; sem resposta da API, só o nome | Gustavo; os dois últimos, decisão técnica |
| D3 | Quem vê | Chave `googleAgendaHabilitado` ligada e `AGENDA_LER` (a permissão das rotas). O e-mail da conta não aparece | Gustavo |
| D4 | Voltar | Sem o menu lateral a tela ganhou a seta: na web é o voltar do navegador (mantém visão e data; o `router.back()` as perde); sem histórico (retorno da autorização), vai à Agenda. No PC, o voltar do navegador | decisão técnica |

## Passos
- [x] 1. `dominio/googleAgenda.situacaoNaAgenda`, a linha (`GoogleAgendaNaLateral`), a seta no celular, jest e e2e — commit/run: —
- [ ] 2. Artigo "Google Agenda" da Ajuda (`ajuda/conteudo.ts`) passar a citar a linha da Agenda, regenerando o `ajuda-do-assistente.json` e os PDFs no lote de integração — commit/run: —

- [x] 3. Situação `NAO_TERMINOU` ("A conexão não terminou", "Conectar de novo"; API sem migration), dica do celular depois de conectar, textos do que vai e do que vem (outras agendas não aparecem) e Ajuda com `ajuda-do-assistente.json` regenerado — commit/run: —

## Fora do escopo
- Migration, escopos do Google, aviso de privacidade e termos.

## O que ficou para trás
- O passo 2 (a Ajuda ainda não cita a linha da Agenda) e os PDFs da Ajuda, no lote de integração.
- Quem desiste de conectar vê "A conexão não terminou" até tentar de novo (não há como dispensar).
- Depois da autorização a página recarrega: no PC (sem seta) o voltar do navegador não retorna à Agenda, retorna ao Google.
- O `router.back()` para a Agenda reabre a visão padrão (medido na web). No app nativo a seta usa o `router.back()` e não foi conferido; outras setas que voltem à Agenda também não.
- A lateral da Agenda sobra 4 px na horizontal (margem negativa da lista de "Minhas agendas"); já era assim antes desta frente.
