# Repetir sozinho quando a API sai do ar na troca de versão

Situação: Em revisão final · Onde: branch `lote/retry-na-troca` · Atualizado: 15/12/2026

## Objetivo
Durante o deploy (troca de slot) a API pode responder 502 ou 503 por alguns segundos. O app repete sozinho as chamadas
que são seguras de repetir e mostra uma faixa neutra "Estamos atualizando", em vez de mostrar erro ao aluno ou ao treinador.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Só repete o que é seguro: leituras, registros com `id` do aparelho (upsert) e POST com `pedidoId`; nunca login, refresh, sair, troca de senha nem DELETE de push-token (`semRepetir`) | Aprovado na revisão | Claude (revisor) / decisão de 14/12 |
| 2 | Teto de 2 min, espera de 1, 2, 4 e 8 s com sorteio de ±20%, prazo do cliente sem repetição, aparelho sem rede falha na hora | — | Claude |
| 3 | Guarda de sessão: a geração sobe em sair, trocar de usuário e recusa do refresh; o que repete não sai com outro token | — | Claude |
| 4 | Faixa neutra fora da margem dos modais; região viva para leitor de tela | — | Claude |

## Passos
- [x] 1. `repetirNaTroca.ts`, `cliente.ts` (repetição e guarda), `FaixaDeAtualizacao.tsx`, `Folha.tsx`; e2e `repetir-na-troca.spec.ts` — commits `93d1cebe`, `40b0e3a0`
- [x] 2. Achados da revisão independente (15/12): testes dos DELETEs de push, margem dos visualizadores de foto (`useMargemDaJanela`), trava de uma consulta por vez na importação assistida, `trocarSenha` sem repetição, região viva na folha — commit `50aac0ac`
- [x] 3. Merge com a main; bateria ampla de Folha (Folha/Esc/filtros 149, financeiro 351+, agenda e ficha 305, sem-faixa-vazia 913; 15/12). Três specs de "sem conexão" (`financeiro-cobranca-avulsa:236`, `financeiro-renegociar:254`, `financeiro-kiwify:264`) passaram a simular a falta de rede com `setOffline` (o `route.abort` deixa `navigator.onLine` verdadeiro e o cliente agora repete em silêncio, por desenho); caso novo da repetição automática na avulsa; nenhuma asserção afrouxada — commit/run: —

## Pendências
- Aparelho (iOS e Android): anúncio da região viva (TalkBack, VoiceOver) e margem sob a barra de status não conferidos.
- `PUT` com `versao` ou DELETE repetidos depois de um 502 já gravado podem dar 409/404; `requisicao` não cancela a repetição ao sair da tela (até 2 min).
- 503 sem JSON repete em qualquer método, inclusive POST de MFA que devolve sessão.
