#!/usr/bin/env bash
# Testes do classificar-migrations.sh num repositório git de mentira (sem rede). Rodam na CI, no job `escopo` do pull request.
set -uo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$AQUI/classificar-migrations.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP" && git init -q && git config core.autocrlf false && git config user.email t@example.com && git config user.name t
SQL=api/src/main/resources/db/migration; JAVA=api/src/main/java/db/migration
mkdir -p "$SQL" "$JAVA"
printf '<project>\n  <parent>\n    <artifactId>plataforma-parent</artifactId>\n    <version>1.10.0</version>\n  </parent>\n  <version>0.1</version>\n</project>\n' > api/pom.xml
echo "CREATE TABLE aluno (id uuid);" > "$SQL/V9__a.sql"; echo "x" > "$SQL/V100__b.sql"; echo c > "$JAVA/V120__c.java"
echo d > "$SQL/afterMigrate__x.sql"
git add -A && git commit -qm base
BASE="$(git rev-parse HEAD)"

falhas=0
confere() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FALHA $1: esperado '$2', veio '$3'"; falhas=$((falhas+1)); fi; }
caso() { # caso <nome> <saída esperada> <comando que monta o commit novo>
  local nome="$1" esperado="$2" montar="$3"
  git checkout -q --detach "$BASE" 2>/dev/null
  eval "$montar"; git add -A; git commit -qm novo --allow-empty
  confere "$nome" "$esperado" "$(bash "$SCRIPT" "$BASE" 2>/dev/null)"
}
nova() { printf '%s\n' "$2" > "$SQL/$1"; } # nova <arquivo> <sql>

caso "sem migration nova: nenhuma" nenhuma "echo x > README.md"
caso "aditivo: tabela nova com FK, colunas nula e com default literal ou now(), comentário e grant" compativel "nova V121__ok.sql \"
CREATE TABLE public.nota (id uuid PRIMARY KEY, aluno_id uuid NOT NULL REFERENCES aluno (id), texto varchar(200));
ALTER TABLE aluno ADD COLUMN apelido varchar(30), ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;
ALTER TABLE aluno ADD COLUMN criado timestamptz NOT NULL DEFAULT now(), ADD COLUMN nivel int DEFAULT -1;
ALTER TABLE aluno ADD COLUMN rotulo varchar(20) NOT NULL DEFAULT 'novo'::character varying, ADD COLUMN lembretes integer[] NOT NULL DEFAULT '{30}'::integer[];
COMMENT ON COLUMN aluno.apelido IS 'Apelido; nunca DROP aqui';
GRANT SELECT ON nota TO \\\${papelApp};\""
caso "VALIDATE sozinho (constraint de um deploy anterior): compativel" compativel "nova V121__v.sql 'ALTER TABLE aluno VALIDATE CONSTRAINT ck;'"
caso "VALIDATE no mesmo arquivo de outro ALTER: quebra" quebra \
  "nova V121__nv.sql 'ALTER TABLE aluno ADD COLUMN a int; ALTER TABLE aluno VALIDATE CONSTRAINT ck;'"
caso "VALIDATE junto de outra ação no mesmo ALTER: quebra" quebra "nova V121__v.sql 'ALTER TABLE aluno ADD COLUMN a int, VALIDATE CONSTRAINT ck;'"
caso "índice e INSERT em tabela criada no mesmo lote: compativel" compativel \
  "nova V121__t.sql 'CREATE TABLE t (id int);'; nova V122__i.sql 'CREATE UNIQUE INDEX ix_t ON t (id); INSERT INTO t VALUES (1);'"
# Achados da revisão de 14/12 (B1 a B6, A1 a A3).
caso "B1: CHECK NOT VALID em tabela que já existe: quebra" quebra "nova V121__k.sql 'ALTER TABLE aluno ADD CONSTRAINT ck CHECK (id IS NOT NULL) NOT VALID;'"
caso "B1: FK NOT VALID em tabela que já existe: quebra" quebra \
  "nova V121__k.sql 'CREATE TABLE nota (id uuid PRIMARY KEY);'; nova V122__k.sql 'ALTER TABLE ONLY aluno ADD CONSTRAINT fk_x FOREIGN KEY (id) REFERENCES nota (id) NOT VALID;'"
caso "B2: CREATE UNIQUE INDEX em tabela que já existe: quebra" quebra "nova V121__i.sql 'CREATE UNIQUE INDEX ix_a ON aluno (id);'"
caso "B2/B6: CREATE UNIQUE INDEX CONCURRENTLY em tabela que já existe: quebra" quebra "nova V121__i.sql 'CREATE UNIQUE INDEX CONCURRENTLY ix_a ON aluno (id);'"
caso "B6: CREATE INDEX CONCURRENTLY sozinho: quebra" quebra "nova V121__i.sql 'CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_a ON public.aluno (id);'"
caso "B6: CONCURRENTLY misturado com outra instrução: quebra" quebra "nova V121__i.sql 'ALTER TABLE aluno ADD COLUMN a int; CREATE INDEX CONCURRENTLY ix_a ON aluno (a);'"
caso "B6: .sql.conf ao lado da migration: quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE t (id int);'; echo executeInTransaction=false > $SQL/V121__t.sql.conf"
caso "B3: CREATE TABLE IF NOT EXISTS não torna a tabela nova: quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE IF NOT EXISTS aluno (id uuid); ALTER TABLE aluno DROP COLUMN id;'"
caso "B4: esquema e aspas não confundem a tabela nova (\"public\".\"x\"): quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE \"public\".\"nova\" (id int); ALTER TABLE \"public\".\"aluno\" DROP COLUMN id;'"
caso "B4: public.\"x\": quebra" quebra "nova V121__t.sql 'CREATE TABLE public.\"nova\" (id int); ALTER TABLE public.\"aluno\" DROP COLUMN id;'"
caso "B4: espaço em volta do ponto: quebra" quebra "nova V121__t.sql 'CREATE TABLE public . aluno2 (id int); ALTER TABLE public . aluno DROP COLUMN id;'"
caso "B5: arquivo com espaço no nome: quebra" quebra "nova 'V121__com espaco.sql' 'CREATE TABLE t (id int);'"
caso "A1: DEFAULT uuidv7(): quebra" quebra "nova V121__v.sql 'ALTER TABLE aluno ADD COLUMN codigo uuid DEFAULT uuidv7();'"
caso "A1: DEFAULT com função própria: quebra" quebra "nova V121__v.sql 'ALTER TABLE aluno ADD COLUMN codigo int NOT NULL DEFAULT proximo_codigo();'"
caso "A2: SET lock_timeout dentro da migration: quebra" quebra "nova V121__s.sql \"SET lock_timeout = '0'; CREATE TABLE t (id int);\""
caso "A3: INSERT ... SELECT depois de ALTER em tabela que já existe: quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE t (id int); ALTER TABLE aluno ADD COLUMN a int; INSERT INTO t SELECT 1 FROM aluno;'"
caso "A3: ALTER em tabela nova com FK para tabela existente, depois INSERT: quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE t (id uuid); ALTER TABLE t ADD CONSTRAINT fk FOREIGN KEY (id) REFERENCES aluno (id); INSERT INTO t SELECT id FROM aluno;'"
# Achados da segunda revisão de 14/12.
caso "B-1: \"--\" no nome não come a primeira instrução: quebra" quebra "nova V121__a--b.sql 'DROP TABLE aluno;'"
caso "1: ADD COLUMN NOT NULL DEFAULT NULL: quebra" quebra "nova V121__n.sql 'ALTER TABLE aluno ADD COLUMN a int NOT NULL DEFAULT NULL;'"
caso "2: \"Aluno\" nova não se confunde com \"aluno\" (a tabela que existe): quebra" quebra \
  "nova V121__q.sql 'CREATE TABLE \"Aluno\" (id int); CREATE INDEX ix_a ON \"aluno\" (id);'"
caso "3: nome de tabela colado a caractere fora de [a-z0-9_.]: quebra" quebra "nova V121__t.sql 'CREATE TABLE t (id int); CREATE INDEX ix ON tá (id);'"
caso "4: CREATE TABLE ... INHERITS de tabela que existe: quebra" quebra "nova V121__h.sql 'CREATE TABLE filho (x int) INHERITS (aluno);'"
caso "6: ALTER em tabela nova depois da trava passa pelas conferências: quebra" quebra \
  "nova V121__t.sql 'CREATE TABLE t (id uuid REFERENCES aluno (id)); ALTER TABLE t ADD CONSTRAINT ck CHECK (id IS NOT NULL);'"
caso "ADD COLUMN ... REFERENCES em tabela que já existe: quebra" quebra "nova V121__r.sql 'ALTER TABLE aluno ADD COLUMN outro_id uuid REFERENCES aluno (id);'"
caso "tabela nova com FK e índice nela: quebra" quebra \
  "nova V121__f.sql 'CREATE TABLE n (id uuid, aluno_id uuid REFERENCES aluno (id)); CREATE INDEX ix_n ON n (aluno_id);'"
caso "contorno: tabela sem FK, índice e a FK no fim: compativel" compativel \
  "nova V121__f.sql 'CREATE TABLE n (id uuid, aluno_id uuid); CREATE INDEX ix_n ON n (aluno_id); ALTER TABLE n ADD CONSTRAINT fk_n FOREIGN KEY (aluno_id) REFERENCES aluno (id);'"
caso "comentário /* */ aninhado: quebra" quebra "nova V121__c.sql \"/* /* */ ' */ DROP TABLE aluno; -- '\""
caso "comentários e strings não enganam" compativel "nova V121__c.sql \"-- DROP TABLE aluno;
/* TRUNCATE aluno; ALTER TABLE aluno RENAME TO x; */
COMMENT ON TABLE aluno IS 'DROP TABLE aluno; TRUNCATE aluno; it''s';
COMMENT ON TABLE aluno IS E'barra \\\\' DROP ';
ALTER TABLE aluno ADD COLUMN \\\"drop\\\" int;\""
caso "DROP TABLE: quebra" quebra "nova V121__d.sql 'DROP TABLE aluno;'"
caso "DROP COLUMN: quebra" quebra "nova V121__d.sql 'ALTER TABLE aluno DROP COLUMN apelido;'"
caso "DROP escondido numa segunda ação do ALTER: quebra" quebra "nova V121__d.sql 'ALTER TABLE aluno ADD COLUMN a int, DROP COLUMN b;'"
caso "RENAME COLUMN: quebra" quebra "nova V121__r.sql 'ALTER TABLE aluno RENAME COLUMN a TO b;'"
caso "ALTER COLUMN TYPE: quebra" quebra "nova V121__t.sql 'ALTER TABLE aluno ALTER COLUMN a TYPE bigint;'"
caso "SET NOT NULL: quebra" quebra "nova V121__n.sql 'ALTER TABLE aluno ALTER COLUMN a SET NOT NULL;'"
caso "ADD COLUMN NOT NULL sem DEFAULT: quebra" quebra "nova V121__n.sql 'ALTER TABLE aluno ADD COLUMN a int NOT NULL;'"
caso "ADD COLUMN com DEFAULT volátil: quebra" quebra "nova V121__v.sql 'ALTER TABLE aluno ADD COLUMN codigo uuid NOT NULL DEFAULT gen_random_uuid();'"
caso "CHECK sem NOT VALID: quebra" quebra "nova V121__k.sql 'ALTER TABLE aluno ADD CONSTRAINT ck CHECK (a > 0);'"
caso "CREATE INDEX sem CONCURRENTLY em tabela existente: quebra" quebra "nova V121__i.sql 'CREATE INDEX ix_a ON aluno (id);'"
caso "TRUNCATE: quebra" quebra "nova V121__t.sql 'TRUNCATE aluno;'"
caso "UPDATE de preenchimento: quebra" quebra "nova V121__u.sql 'UPDATE aluno SET a = 1;'"
caso "INSERT em tabela existente: quebra" quebra "nova V121__u.sql 'INSERT INTO aluno VALUES (1);'"
caso "bloco DO: quebra" quebra "nova V121__do.sql 'DO \$\$ BEGIN CREATE TABLE z (id int); END \$\$;'"
caso "migration Java nova: quebra" quebra "echo n > $JAVA/V121__Nova.java"
caso "migration existente alterada: quebra" quebra "echo y >> $SQL/V9__a.sql"
caso "callback do Flyway alterado: quebra" quebra "echo y >> $SQL/afterMigrate__x.sql"
caso "versão da plataforma mudou: quebra" quebra "sed -i 's|1.10.0|1.11.0|' api/pom.xml"

git checkout -q --detach "$BASE"
confere "base vazia: quebra" quebra "$(bash "$SCRIPT" "" 2>/dev/null)"
confere "base fora do histórico: quebra" quebra "$(bash "$SCRIPT" 0123456789012345678901234567890123456789 2>/dev/null)"
motivo="$(git checkout -q --detach "$BASE"; nova V121__d.sql 'SELECT 1;'; git add -A; git commit -qm m; bash "$SCRIPT" "$BASE" 2>&1 >/dev/null)"
[[ "$motivo" == *"V121__d.sql"*"fora da lista"* ]]; confere "o motivo diz o arquivo e a regra" 0 $?

# --rotulo dá o mesmo que a conta antiga do deploy.yml (ls nas duas pastas, ordem numérica, mais a versão da plataforma).
git checkout -q --detach "$BASE"; echo n > "$SQL/V1000__depois.sql"; git add -A; git commit -qm r
antigo="$(ls "$SQL" "$JAVA" | grep -E '^V[0-9]+__' | sort -t_ -k1.2,1n | tail -1)+plataforma-$(sed -n '/<parent>/,/<\/parent>/p' api/pom.xml | sed -n 's|.*<version>\(.*\)</version>.*|\1|p' | head -1)"
confere "--rotulo igual à conta antiga ($antigo)" "$antigo" "$(bash "$SCRIPT" --rotulo HEAD)"
confere "--rotulo de outro commit (a base)" "V120__c.java+plataforma-1.10.0" "$(bash "$SCRIPT" --rotulo "$BASE")"
echo executeInTransaction=false > "$SQL/V1000__depois.sql.conf"; git add -A; git commit -qm conf
confere "--rotulo ignora o .conf ao lado da maior migration" "V1000__depois.sql+plataforma-1.10.0" "$(bash "$SCRIPT" --rotulo HEAD)"

[ "$falhas" = 0 ] && echo "classificar-migrations: tudo certo" || { echo "classificar-migrations: $falhas falha(s)"; exit 1; }
