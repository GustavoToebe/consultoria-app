# Performance (lote 1C, 14/12)

Situação: Em andamento (revisão do lote 1C corrigida, falta integrar) · Onde: branch `lote/performance` (worktree `wt-performance`), sem commit · Atualizado: 14/12/2026

## Objetivo
Menos idas ao banco e à rede no uso do dia a dia do treinador (autenticação, painel, menu, biblioteca e listas) e menos bytes no primeiro carregamento do app, sem mudar regra de negócio nem isolamento por consultoria.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Chave do `CacheDeAutenticacao` | Só `usuarioId` (desvio do plano, que pedia `usuarioId` + `consultoriaId`): o id é global e a entrada leva a consultoria lida do banco junto com o usuário; quem preenche o tenant usa a da entrada, nunca a do token | Executor, aceito na revisão do lote 1C |
| D2 | TTL do cache de autenticação | `treinos.autenticacao.cache-ttl`, padrão e teto 10 s por instância; invalidação no commit (listeners Hibernate `POST_COMMIT_UPDATE`/`DELETE` de `Usuario` e `Perfil`) com geração; `0s` no `application-test.yml`, exceto `CacheDeAutenticacaoIntegrationTest` | Plano do lote |
| D3 | Cabeçalho da biblioteca e do catálogo | `Cache-Control: private, no-cache` com ETag (no lugar de `no-store`) | Plano do lote |
| D4 | Migration do índice | V199 **provisória**: renumerar para o próximo V### livre na integração e acertar `FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest` e o AGENTS.md | Regra do projeto |

## Passos
- [x] P1.1 Cache de autenticação (`security/CacheDeAutenticacao`, usado pelo `JwtAuthenticationFilter` e pelo `UsuariosDoApp`): sem cache negativo, fora de transação, invalidado no commit — commit/run: —
- [x] P1.2 `execucao/IndicesDeVersao` em LRU de 2000 entradas por (consultoria, versão), esquecido na anonimização (`esquecerDoAluno`) — commit/run: —
- [x] Índice `ix_pasta_plano_ativas_fim` (V199 provisória, `V199__indices_e_painel_performance.sql`) e a atividade recente do painel agrupada no banco — commit/run: —
- [x] `GET /painel/contadores-menu` (só números; `null` sem a permissão, nunca zero) e o menu do treinador num pedido só, na chave `contadoresDoMenu:<usuarioId>` do cache da sessão, piso de 15 s na troca de tela e na volta ao app ou à aba — commit/run: —
- [x] ETag da biblioteca e do catálogo (`biblioteca/EtagDaBiblioteca`, consultoria no hash; 304 sem corpo). Custo aceito: biblioteca e catálogo ficam no disco do navegador depois do logout (sem dado de aluno) — commit/run: —
- [x] SWR das listas (alunos, atualizações, biblioteca) pelo `ui/cacheDaSessao` — commit/run: —
- [x] Fontes sob demanda (`tema/fontesDaMarca`): de 2.026.036 B em 21 arquivos para 566.352 B em 6 — commit/run: —
- [x] Correções da revisão do lote 1C: ETag provado com corpo idêntico entre consultorias (I3), contadores comparados com envio real e com membro travado em "Só os próprios alunos" (I4), chave por conta e piso no `focus` do menu (N6), documentação das armadilhas e invariantes — commit/run: —
- [ ] Integração: renumerar a V199, `mvn verify`, e2e das áreas tocadas — commit/run: —

Verify do lote antes da revisão: 4732 testes, 0 falhas (cache de autenticação desligado nas suítes, exceto 3 testes).

## Fora do escopo
- P1.3 (tirar xlsx e pdf.js do bundle): premissa errada, o app não os tem. O peso real é o `lucide-react-native` importado da raiz (cerca de 3.734 ícones, cerca de 475 imports); sugestão: import profundo por ícone. Não executado.
- `-XX:AOTCache` na JVM: fica para o lote 0.

## Riscos
- Defasagem de até 10 s entre as duas instâncias na troca blue-green: a invalidação vale só na instância que gravou (permissão retirada ainda vale; quem acabou de trocar senha ou MFA pode levar 401 na outra).
- Escritas em massa em `usuario`/`perfil` (JPQL `@Modifying`, JDBC) escapam da invalidação e esperam o TTL.
- `IndicesDeVersao`: se `TextoLivreDosPlanos.CAMPOS` passar a incluir `nome`, vira furo de anonimização; o `pastaId` vem de coluna mutável hoje só preenchida em plano novo.

## O que ficou para trás
- Memória do LRU do `IndicesDeVersao` cheio (teto 2000) não medida; estimativa de 40 a 100 MB. Medir com o heap da produção.
- Refrescar o contador do menu ao aceitar ou recusar inscrição em Interessados (hoje só na próxima troca de tela, com piso de 15 s).
- Import profundo dos ícones do `lucide-react-native` (P1.3 real), se o Gustavo quiser.
