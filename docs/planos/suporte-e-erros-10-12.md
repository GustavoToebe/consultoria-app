# Suporte da Central e relatório de erros

Situação: Em andamento (escrita do suporte implementada, sem commit; aguardando revisão) · Onde: branch `feat/suporte-e-erros` (worktree `suporte-e-erros`, base `fa235b0f`: commit `63f72095` + main mergeada) · Atualizado: 10/12/2026

## Objetivo
Fechar as duas partes do contrato v1 que estavam fora de escopo (`docs/integracao-central.md`, antiga seção 7): o "Entrar em
suporte" da Central passa a abrir a consultoria em modo suporte (antes dava 404) e as respostas 5xx do app chegam à Central em lote.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Escopo, rotas, uso único, 2 min, fragmento, troca pública com limite por IP, JWT curto sem refresh, faixa, só 5xx, sem dado pessoal | conforme o pedido | Gustavo (pedido de 10/12) |
| D2 | Permissões do suporte | ~~só leitura~~ → **acesso do dono**: as permissões do perfil Administrador da consultoria (as mesmas do dono, com as chaves de funcionalidade dele). Barrado (403 na cadeia, caminho casado como o MVC, `PathPatternRequestMatcher`): escrita em `/auth/**` (menos o "Sair"), `/eu/**`, `/termos/**`, `/minha-conta/**`, `/usuarios/**` e `/perfis/**` (`SessaoDeSuporte.CONTA_E_EQUIPE`); e, até decisão, `SessaoDeSuporte.SENSIVEIS`: formas de recebimento, Overtraining Pay, recebimento online, Kiwify, conexão do WhatsApp, acesso e convite do aluno (inclusive em lote: `POST /alunos/lote/convites` e `/alunos/lote/acesso/liberar`); e o acesso automático pelo e-mail (`AcessoAutomaticoDoAluno.liberarPeloEmail`) nunca roda em suporte: cadastro, edição e importação salvam o aluno sem acesso, sem erro | Gustavo, 10/12 ("Precisa alterar também"); equipe e sensíveis: revisão de segurança de `be683097` (sensíveis a confirmar pelo Gustavo) |
| D3 | Autor das ações | usuário técnico "Suporte da Central" por consultoria (`usuario.tecnico`, V149): criado na primeira troca (`on conflict do nothing` no índice parcial `ux_usuario_tecnico`), perfil Administrador pelo gatilho, sem senha (CHECK), e-mail `.invalid`; o JWT segue com o id da sessão e o filtro resolve o técnico no banco a cada requisição. Fora de toda lista e contagem de equipe (métodos do `UsuarioRepository`, SQL da conciliação e do fundador), do login, OTP e redefinição (`buscarTodosPorEmail`), do token comum e das rotas de equipe (404); aluno criado em suporte vai ao primeiro treinador | coordenador + executor, 10/12 |
| D4 | Validade da sessão | 30 min a partir da troca, conferida a cada requisição (`suporte_codigo.usado_em`, `encerrado_em`); sem renovação | executor, 10/12 |
| D5 | Instância bloqueada | aceita suporte (o contrato pede) | executor, 10/12 |
| D6 | Autor na auditoria | `usuario_id` = técnico e `auditoria.suporte_id` em **toda** gravação feita na sessão (`AuditoriaGravacao` lê do contexto de segurança), além da entrada (`SUPORTE_INICIADO`) e da saída (`SUPORTE_ENCERRADO`); a lista mostra "Suporte — operador (e-mail)"; motivo só na tela da auditoria, lido da `suporte_codigo` | executor, 10/12 |
| D10 | Achados da revisão de `be683097` | equipe barrada (convite próprio + desativar o dono criaria um Administrador permanente); barreira por caminho decodificado; técnico nunca responsável (validadores de aluno, agenda, inscrição, filtro de membros, importação completa e push do financeiro); `SUPORTE_ESCRITA` em toda escrita (interceptor, transação própria, método + rota pelo modelo + status); e-mail do técnico com uuid novo e busca antes do insert | revisão, 10/12 |
| D9 | Achados da revisão de segurança de `63f72095` | operador e motivo fora dos claims do JWT (literais fixos); retenção de `suporte_codigo` com a da auditoria; índice `ix_auditoria_suporte`; "Sair" tenta de novo uma vez; doc 400 em vez de 422 | revisão, 10/12 |
| D7 | Captura dos 5xx | interceptor do Spring MVC; fila de 1000, lotes de 100 a cada 60 s; falha descarta (sem laço); só o código da `ApiException`, nunca a mensagem | executor, 10/12 |
| D8 | "Outro produto 403" | não se aplica à entrada do app (a chave de entrada não tem produto; quem escopa é a Central). Na saída vai o `TREINOS_INTEGRACAO_PRODUTO` | executor, 10/12 |

## Passos
- [x] 1. Migration V149 (`suporte_codigo`, `auditoria.suporte_id`) e totais 140 — commit: —
- [x] 2. API: rota assinada, troca pública, sair, sessão só leitura, `/eu` com `suporte`, auditoria — commit: —
- [x] 3. Relatório de erros (captura 5xx, fila, envio assinado) — commit: —
- [x] 4. App: `/suporte`, faixa no treinador, sair, ações na auditoria; regra em `dominio/sessaoDeSuporte.ts` — commit: —
- [x] 5. Docs: `integracao-central.md` 5.3, `AGENTS.md` — commit: —
- [x] 6. Revisão de segurança independente do `63f72095` (coordenador); achados aplicados (D9) — commit: —
- [x] 7. Escrita do suporte (D2, D3, D6): V149 editada (`usuario.tecnico`), filtro, auditoria, exclusões, app e e2e — commit: —
  Evidência: `SuporteDaCentralIntegrationTest` 16/16; e2e `suporte-da-central.spec.ts` 6/6; tsc, lint e jest dos tocados verdes.
- [x] 8. Revisão da escrita do suporte (`be683097`, PR #217); achados aplicados (D10) — commit: —
- [ ] 9. Gustavo decide os sensíveis (D2); conferência final e merge do PR #217

## Fora do escopo
- Erro lançado nos filtros de segurança (antes do MVC) não vai ao relatório.

## O que ficou para trás
- Ações em suporte mostram "Suporte da Central" em "criado por"/"publicado por" (aceito pelo Gustavo); responsável de aluno, agenda ou interessado nunca é o técnico (404 se escolhido pelo id; aluno novo vai ao primeiro treinador ativo).
- Escrita barrada na cadeia de segurança (403) não chega ao `SUPORTE_ESCRITA`: a tentativa recusada não vai à auditoria.
- Aluno criado ou com e-mail trocado em suporte fica sem acesso ao app até o dono liberar (cartão Acesso ou lote).
- O suporte vê dado sensível (dieta, anamnese, financeiro) como o dono: é o pedido; o acesso fica na auditoria com o operador.
- Recarregar a página encerra a sessão de suporte (sem refresh, por desenho).
