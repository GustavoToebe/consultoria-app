# Suporte da Central e relatório de erros

Situação: Em andamento (implementado, aguardando revisão de segurança) · Onde: branch `feat/suporte-e-erros` (worktree `suporte-e-erros`, base `09ef082d`, sem commit) · Atualizado: 10/12/2026

## Objetivo
Fechar as duas partes do contrato v1 que estavam fora de escopo (`docs/integracao-central.md`, antiga seção 7): o "Entrar em
suporte" da Central passa a abrir a consultoria em modo suporte (antes dava 404) e as respostas 5xx do app chegam à Central em lote.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Escopo, rotas, uso único, 2 min, fragmento, troca pública com limite por IP, JWT curto sem refresh, faixa, só 5xx, sem dado pessoal | conforme o pedido | Gustavo (pedido de 10/12) |
| D2 | Permissões do suporte | **só leitura**: em GET/HEAD as `*_LER` não sensíveis do catálogo, sem `DIETA_LER`; escrita (menos o "Sair") barrada na cadeia de segurança por `SessaoDeSuporte.escritaBarrada` (403 antes da validação e do `@PreAuthorize`) | executor, 10/12, a confirmar pela revisão de segurança (alternativa: acesso total, como o Servirea) |
| D3 | Por que não escrever | `principal.usuarioId()` alimenta FKs para `usuario` em ~220 lugares; o suporte não é usuário. Escrita pediria um usuário real ou outro autor em cada tabela | executor, 10/12 |
| D4 | Validade da sessão | 30 min a partir da troca, conferida a cada requisição (`suporte_codigo.usado_em`, `encerrado_em`); sem renovação | executor, 10/12 |
| D5 | Instância bloqueada | aceita suporte (o contrato pede) | executor, 10/12 |
| D6 | Autor na auditoria | coluna `auditoria.suporte_id`; entrada (`SUPORTE_INICIADO`) e saída (`SUPORTE_ENCERRADO`); motivo só na tela da auditoria, lido da `suporte_codigo` | executor, 10/12 |
| D7 | Captura dos 5xx | interceptor do Spring MVC; fila de 1000, lotes de 100 a cada 60 s; falha descarta (sem laço); só o código da `ApiException`, nunca a mensagem | executor, 10/12 |
| D8 | "Outro produto 403" | não se aplica à entrada do app (a chave de entrada não tem produto; quem escopa é a Central). Na saída vai o `TREINOS_INTEGRACAO_PRODUTO` | executor, 10/12 |

## Passos
- [x] 1. Migration V149 (`suporte_codigo`, `auditoria.suporte_id`) e totais 140 — commit: —
- [x] 2. API: rota assinada, troca pública, sair, sessão só leitura, `/eu` com `suporte`, auditoria — commit: —
- [x] 3. Relatório de erros (captura 5xx, fila, envio assinado) — commit: —
- [x] 4. App: `/suporte`, faixa no treinador, sair, ações na auditoria; regra em `dominio/sessaoDeSuporte.ts` — commit: —
- [x] 5. Docs: `integracao-central.md` 5.3, `AGENTS.md` — commit: —
- [ ] 6. Revisão de segurança independente (coordenador)
- [ ] 7. PR separado (tem migration); ao juntar com o #214 (V148), o total vai a 141

## Fora do escopo
- Escrita pelo suporte (D2/D3).
- Erro lançado nos filtros de segurança (antes do MVC) não vai ao relatório.
- Limpeza das linhas antigas de `suporte_codigo`.

## O que ficou para trás
- Telas do treinador que leem por POST autenticado falham em modo suporte (403).
- Recarregar a página encerra a sessão de suporte (sem refresh, por desenho).
