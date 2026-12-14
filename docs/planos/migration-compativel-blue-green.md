# Migration compatível sobe em blue-green (sem queda da API)

Situação: Em andamento (código e testes locais prontos, sem commit) · Onde: branch `lote/migration-compativel` · Atualizado: 14/12/2026

## Objetivo
Hoje todo deploy com migration nova para a API antiga antes (cerca de 1 min sem `/api`). Com a regra expand/contract, a migration
só aditiva sobe pelo blue-green da VPS: o Flyway do slot novo migra com o antigo atendendo, sem queda.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Regra expand/contract | No mesmo deploy só o que é aditivo; o resto num deploy seguinte, quando o código no ar já não usa (AGENTS.md, item "Migration nova") | Coordenação (lote de 14/12) |
| 2 | Quem classifica | `.github/scripts/classificar-migrations.sh <base>` → `compativel`, `quebra` ou `nenhuma`; lista do que é permitido, na dúvida `quebra` | Executor, revisão do advisor |
| 3 | Base | A mesma do `partes-mudadas.sh` (último push da `main` com deploy verde), no job `escopo` (único com o histórico inteiro) | Executor |
| 4 | Rótulos da imagem da API | `br.plataforma.migration-compat` e `br.plataforma.migration-compat-base` (rótulo de migration da base), ao lado do `migration-ultima`; a Central só sobrepõe com `compativel` e base igual à migration no ar | Executor, revisão do advisor |
| 5 | Conta do `migration-ultima` | Passou para `classificar-migrations.sh --rotulo <commit>` (a mesma serve para a base); saída igual à conta antiga, provada no teste | Executor |
| 6 | Sempre `quebra` | Migration Java, migration existente alterada, callback do Flyway, versão nova da `plataforma`, base vazia ou fora do histórico | Executor |

## Passos
- [x] 1. `classificar-migrations.sh` e `classificar-migrations.test.sh` (no passo de testes dos scripts do `escopo`) — commit/run: —
- [x] 2. `deploy.yml`: `escopo` calcula e expõe `migracao-compat` e `migracao-base`; `imagem-api` grava os dois rótulos — commit/run: —
- [x] 3. AGENTS.md, item "Migration nova" — commit/run: —
- [ ] 4. Lado da Central (`atualizar.sh`/`comum.sh`, branch `lote/migration-blue-green` do repositório central) — commit/run: —
- [ ] 5. Primeiro deploy com migration aditiva acompanhado na VPS (conferir o rótulo com `docker image inspect` e o log do `atualizar.sh`) — commit/run: —

## Flyway e índice CONCURRENTLY
Fonte: as classes do Flyway 12.4.0 (a versão no `~/.m2`, `flyway-core` e `flyway-database-postgresql`), lidas em 14/12. A skill do
Context7 carregou, mas as ferramentas de consulta dela não estavam disponíveis nesta sessão, então a documentação não foi consultada.
- Confirmado no código: o parser do PostgreSQL marca como "não roda em transação" as instruções que casam com
  `^(CREATE|DROP)( UNIQUE)? INDEX CONCURRENTLY` (e também `REINDEX ... SCHEMA|DATABASE|SYSTEM`, `VACUUM`, `ALTER SYSTEM` e
  `ALTER TYPE ... ADD VALUE`), e a migration roda fora de transação sozinha, sem configuração.
- Confirmado no código: se a mesma migration mistura instrução transacional com uma dessas, a subida falha ("Detected both transactional
  and non-transactional statements within the same migration (even though mixed is false)"), a menos que `mixed` esteja ligado. O projeto
  não liga `mixed` nem `group` (`application*.yml`). Por isso o índice `CONCURRENTLY` fica **sozinho no arquivo**.
- Confirmado no código: existe configuração por script em arquivo `.conf` ao lado da migration, com `executeInTransaction`
  (`SqlScriptMetadata`); o classificador ignora `V<n>__x.sql.conf`. Para o `CONCURRENTLY` ele não é necessário (a detecção já basta).
- Existe a opção `flyway.postgresql.transactional.lock` (`FLYWAY_POSTGRESQL_TRANSACTIONAL_LOCK`). **Não conferido:** o efeito dela
  sobre o `CREATE INDEX CONCURRENTLY` (a trava transacional do Flyway pode deixá-lo esperando) nem a propriedade do Spring Boot 4.1 que a
  expõe. Antes da primeira migration com `CONCURRENTLY`: confirmar isso na documentação e ensaiar a subida no `mvn verify`.
- Armadilha: `CREATE INDEX CONCURRENTLY` que falha (inclusive por `lock_timeout`) deixa o índice `INVALID`; fora de transação a falha fica
  no histórico e a próxima subida para até um `repair` (e um `DROP INDEX CONCURRENTLY` do índice inválido). `IF NOT EXISTS` passa por cima
  de um índice `INVALID` sem avisar.

## Fora do escopo
- Classificar como compatível refazer CHECK de enum (`DROP` + `ADD`), função, trigger e `DO`: saem como `quebra` (a maioria das
  migrations recentes, V121 a V155, sai `quebra` por isso; a V154 por índice sem `CONCURRENTLY`).

## O que ficou para trás
- `lock_timeout` das migrations (60 s em `application-docker.yml`, `spring.flyway.init-sqls`, e na URL do Flyway do módulo auth): no
  caminho sobreposto um `ALTER TABLE` esperando trava segura todas as requisições do slot antigo naquela tabela por até 60 s. Proposta:
  `${TREINOS_MIGRACAO_LOCK_TIMEOUT:60s}` nos dois lugares, o compose do consultoria passando `TREINOS_MIGRACAO_LOCK_TIMEOUT:
  ${API_LOCK_TIMEOUT_MIGRACAO:-60s}` e o `comum.sh` da Central exportando 5 s só no modo `migration-compativel`. Também em
  "Pendências soltas".
