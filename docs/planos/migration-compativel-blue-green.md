# Migration compatível sobe em blue-green (sem queda da API)

Situação: Em andamento (commit 632beb82 mais as correções da revisão independente de 14/12, sem commit) · Onde: branch `lote/migration-compativel` · Atualizado: 14/12/2026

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
| 5 | Conta do `migration-ultima` | `classificar-migrations.sh --rotulo <commit>` (a mesma serve para a base); saída igual à conta antiga, só com `.sql`/`.java` (um `.conf` não muda o rótulo) | Executor, revisão de 14/12 |
| 6 | Sempre `quebra` | Migration Java, `.sql.conf`, migration existente alterada, callback do Flyway, nome com espaço ou caractere fora de `[A-Za-z0-9_.-]`, versão nova da `plataforma`, base vazia ou fora do histórico, leitura que falha | Executor, revisão de 14/12 |
| 7 | Revisão independente de 14/12 | `quebra` também para: constraint em tabela que já existe, mesmo `NOT VALID` (B1); índice em tabela que já existe, inclusive `UNIQUE` (B2); `CONCURRENTLY` em qualquer caso, até ser ensaiado (B6); `CREATE TABLE IF NOT EXISTS` não conta como tabela nova (B3); DEFAULT fora de literal, `now()` e `current_*` (A1); qualquer `SET` (A2); depois de pegar trava em tabela que já existe (ALTER ou FK para ela), só mais ALTER, COMMENT e GRANT no arquivo (A3); comentário `/* */` aninhado | Revisão independente |
| 8 | `lock_timeout` das migrations | `TREINOS_MIGRACAO_LOCK_TIMEOUT` em `application-docker.yml` (init-sqls e URL do módulo auth), padrão 60 s; o deploy sobreposto da Central passa 2 s | Revisão independente de 14/12 |
| 9 | Segunda revisão de 14/12 | `quebra` também para: `--` no nome (o marcador da análise virava comentário; e o marcador agora tem de ocupar a instrução inteira) (B-1); `DEFAULT NULL` (1); `INHERITS` (4); `ADD COLUMN ... REFERENCES` em tabela que já existe; ALTER em tabela nova depois da trava passa pelas conferências (6); nome de tabela colado a caractere fora de `[a-z0-9_.]` (3). Identificador entre aspas vira `qid_<hex>` (`"Aluno"` não se confunde com `aluno`) (2). Tabela nova com FK e índice nela sai `quebra`; contorno no AGENTS.md | Revisão independente |
| 10 | Rótulo de migration igual (item 5 da segunda revisão) | Fica como está: o `atualizar.sh` só consulta a classificação quando o rótulo muda, então callback `afterMigrate` alterado, `R__` novo ou `V` em subpasta sobem sobrepostos. Mudar faria uma `V` editada (checksum diferente) parar a API antiga antes e deixar o serviço fora do ar, em vez de o Flyway do slot novo falhar sem estrago com a antiga atendendo | Coordenação, segunda revisão de 14/12 |

## Passos
- [x] 1. `classificar-migrations.sh` e `classificar-migrations.test.sh` (no passo de testes dos scripts do `escopo`) — commit/run: 632beb82; correções da revisão em b089ba07; segunda revisão (mais 9 casos) sem commit
- [x] 2. `deploy.yml`: `escopo` calcula e expõe `migracao-compat` e `migracao-base`; `imagem-api` grava os dois rótulos — commit/run: 632beb82
- [x] 3. AGENTS.md, item "Migration nova" — commit/run: 632beb82; texto da revisão em b089ba07; segunda revisão (FK + índice, rótulo igual) sem commit
- [x] 4. `lock_timeout` lido de `TREINOS_MIGRACAO_LOCK_TIMEOUT` (`application-docker.yml`, `ConfiguracaoProducaoTest`) — commit/run: b089ba07
- [ ] 5. Lado da Central (`atualizar.sh`/`comum.sh`/compose, branch `lote/migration-blue-green` do repositório central) — commit/run: 83bd5bd e 08d43a8 lá; segunda revisão sem commit
- [ ] 6. Primeiro deploy com migration aditiva acompanhado na VPS (conferir o rótulo com `docker image inspect` e o log do `atualizar.sh`) — commit/run: —

## Flyway e índice CONCURRENTLY
Fonte: as classes do Flyway 12.4.0 (a versão no `~/.m2`, `flyway-core` e `flyway-database-postgresql`), lidas em 14/12. A skill do
Context7 carregou, mas as ferramentas de consulta dela não estavam disponíveis nesta sessão, então a documentação não foi consultada.
Por enquanto o classificador dá `quebra` para todo `CONCURRENTLY`.
- Confirmado no código: o parser do PostgreSQL marca como "não roda em transação" as instruções que casam com
  `^(CREATE|DROP)( UNIQUE)? INDEX CONCURRENTLY` (e também `REINDEX ... SCHEMA|DATABASE|SYSTEM`, `VACUUM`, `ALTER SYSTEM` e
  `ALTER TYPE ... ADD VALUE`), e a migration roda fora de transação sozinha, sem configuração.
- Confirmado no código: se a mesma migration mistura instrução transacional com uma dessas, a subida falha ("Detected both transactional
  and non-transactional statements within the same migration (even though mixed is false)"), a menos que `mixed` esteja ligado. O projeto
  não liga `mixed` nem `group` (`application*.yml`). Quando o `CONCURRENTLY` entrar, fica **sozinho no arquivo**.
- Confirmado no código: existe configuração por script em arquivo `.conf` ao lado da migration, com `executeInTransaction`
  (`SqlScriptMetadata`). O classificador dá `quebra` para o `.conf`, e o `--rotulo` o ignora.
- Existe a opção `flyway.postgresql.transactional.lock` (`FLYWAY_POSTGRESQL_TRANSACTIONAL_LOCK`). **Não conferido:** o efeito dela
  sobre o `CREATE INDEX CONCURRENTLY` (a trava transacional do Flyway pode deixá-lo esperando) nem a propriedade do Spring Boot 4.1 que a
  expõe. Para liberar o `CONCURRENTLY`: confirmar isso na documentação e ensaiar a subida no `mvn verify`.
- Armadilha: `CREATE INDEX CONCURRENTLY` que falha (inclusive por `lock_timeout`) deixa o índice `INVALID`; fora de transação a falha fica
  no histórico e a próxima subida para até um `repair` (e um `DROP INDEX CONCURRENTLY` do índice inválido). `IF NOT EXISTS` passa por cima
  de um índice `INVALID` sem avisar.

## Fora do escopo
- Classificar como compatível refazer CHECK de enum (`DROP` + `ADD`), função, trigger e `DO`: saem como `quebra` (a maioria das
  migrations recentes, V121 a V155, sai `quebra` por isso; a V154 por índice em tabela que já existe).

## O que ficou para trás
- Liberar `CREATE INDEX CONCURRENTLY` como compatível depois do ensaio no Flyway (seção acima). Também em "Pendências soltas".
- `PapeisBancoIntegrationTest` (Testcontainers) não foi rodado depois da variável nova: ele confere os 60 s padrão.
