#!/usr/bin/env bash
# Diz se as migrations novas desde <base> podem rodar com a API anterior ainda atendendo (deploy blue-green sem queda na VPS).
#
# Uso: classificar-migrations.sh <base>               (rode dentro do repositório, com o histórico: checkout com fetch-depth 0)
#      classificar-migrations.sh --rotulo <commit>    rótulo br.plataforma.migration-ultima daquele commit
#   <base> = a mesma do partes-mudadas.sh: no push da main, o último commit cujo deploy deu certo.
#
# Saída: uma palavra em stdout, `compativel`, `quebra` ou `nenhuma`; o motivo vai para stderr. O script nunca falha o job.
# O deploy.yml grava a palavra no rótulo br.plataforma.migration-compat e o rótulo da base em br.plataforma.migration-compat-base;
# o atualizar.sh da Central só sobrepõe os slots com `compativel` E a base igual à migration que está no ar.
# Regra expand/contract (AGENTS.md, item "Migration nova"): no mesmo deploy só o que é aditivo; constraint e índice em tabela que já
# existe, remover, renomear, mudar tipo, SET NOT NULL e mexer em dado vão para um deploy seguinte, como `quebra`.
# É uma lista do que é permitido: instrução fora dela é `quebra`. NA DÚVIDA É SEMPRE `quebra` (a API antiga para antes, como sempre foi).
set -uo pipefail
SQL=api/src/main/resources/db/migration
JAVA=api/src/main/java/db/migration

plataforma() { git show "$1:api/pom.xml" | sed -n '/<parent>/,/<\/parent>/p' | sed -n 's|.*<version>\(.*\)</version>.*|\1|p' | head -1; }
# A mesma conta que o passo "Tag e rótulo de migration" sempre fez (a maior das duas pastas pelo número, mais a versão da plataforma),
# só com migration de verdade (.sql e .java): um .conf ao lado não muda o rótulo.
rotulo() {
  local m
  m="$(git ls-tree --name-only "$1" -- "$SQL/" "$JAVA/" | sed 's|.*/||' | grep -E '^V[0-9]+__.*\.(sql|java)$' | sort -t_ -k1.2,1n | tail -1)"
  echo "${m}+plataforma-$(plataforma "$1")"
}
if [ "${1:-}" = --rotulo ]; then
  git cat-file -e "${2:-}^{commit}" 2>/dev/null || { echo "commit inválido" >&2; exit 1; }
  rotulo "$2"; exit 0
fi

quebra() { echo quebra; echo "migrations: quebra ($1)" >&2; exit 0; }
base="${1:-}"
[[ "$base" =~ ^[0-9a-f]{40}$ ]] || quebra "sem base"
git cat-file -e "${base}^{commit}" 2>/dev/null || quebra "base fora do histórico"
[ "$(plataforma "$base")" = "$(plataforma HEAD)" ] || quebra "a versão da plataforma mudou (o módulo auth migra o schema plataforma de dentro do jar)"
mudancas="$(git diff --no-renames --name-status "$base" HEAD -- "$SQL" "$JAVA")" || quebra "diff falhou"
if [ -z "$mudancas" ]; then echo nenhuma; echo "migrations: nenhuma nova desde ${base:0:12}" >&2; exit 0; fi

novas=()
while IFS=$'\t' read -r st arq; do
  [ "$st" = A ] || quebra "$arq mudou ($st): migration que já existe não se altera"
  # Nome só com letras, números, _ . e - (sem "--", que abriria comentário): o nome vai para o marcador da análise e para o git show.
  [[ "$arq" =~ ^$SQL/V[0-9]+__[A-Za-z0-9_.-]*\.sql$ && "$arq" != *--* ]] || quebra "$arq: só migration SQL versionada, com nome simples, é conferida (Java, .conf, callback e outros não)"
  novas+=("$arq")
done <<< "$mudancas"

# Analisa as novas em ordem de versão, numa leitura só: tabela criada numa migration conta como nova nas seguintes.
read -r -d '' ANALISE <<'PERL'
my $s = do { local $/; <STDIN> };
# Comentários, literais e corpos $tag$...$tag$ saem numa passada só, na ordem em que aparecem: o que está dentro de um não abre o
# outro. Identificador entre aspas vira palavra própria em hexadecimal, colada ao que vem em volta ("Aluno" não vira a tabela aluno
# e "drop" não se passa por comando). Comentário /* */ aninhado (o Postgres aceita) é recusado: aqui ele terminaria cedo demais.
my $aninhado = 0;
$s =~ s{(\b[eE]'(?:[^'\\]|\\.|'')*')|('(?:[^']|'')*')|(--[^\n]*)|(/\*.*?\*/)|(\$(\w*)\$.*?\$\6\$)|"((?:[^"]|"")*)"}{
  defined $1 || defined $2 ? "''" : defined $5 ? ' $$ ' : defined $7 ? 'qid_' . unpack('H*', $7)
  : defined $4 ? do { $aninhado = 1 if substr($4, 2) =~ m{/\*}; ' ' } : ' '
}gse;
my %nova; my $arquivo = '?'; my $travou = 0; # $travou: o arquivo já pegou trava em tabela que existe (fica até o commit)
sub recusa { my ($t, $m) = @_; print "$arquivo: $m: " . substr($t, 0, 90) . "\n"; exit 1 }
sub nome { my ($n, $t) = @_; recusa($t, 'nome de tabela ilegível') if $n eq '' || $n =~ /\.$/; $n =~ s/^public\.//; $n }
recusa('', 'comentário /* */ aninhado') if $aninhado;
# DEFAULT que não reescreve a tabela: literal (com ou sem cast), booleano ou o instante/data da transação. Função própria,
# uuidv4/uuidv7, gen_random_uuid, nextval e afins são voláteis e reescrevem a tabela inteira sob trava. DEFAULT NULL fica fora
# (com NOT NULL junto falharia sob trava; coluna nula basta não ter DEFAULT).
my $cast = qr/(?:::[a-z_][a-z0-9_ ]*(?:\(\d+(?:,\d+)?\))?(?:\[\])?)?/;
my $default_ok = qr/^(?:''|-?\d+(?:\.\d+)?|true|false|now\(\)|current_timestamp|current_date|current_time|localtimestamp|localtime)$cast$/;
my $fim = qr/(?=[ (]|$)/; # o nome da tabela termina em espaço, parêntese ou no fim; colado a outra coisa cai na recusa final
for my $st (split /;/, $s) {
  my $t = lc $st; $t =~ s/\s+/ /g; $t =~ s/^ | $//g;
  next if $t eq '';
  # Marcador inteiro na própria instrução: o que vier colado (um "--" no nome comendo o ";") cai na recusa final.
  if ($st =~ /^\s*\@\@arquivo (\S+)\s*$/) { $arquivo = $1; $travou = 0; next }
  recusa($t, 'nome com espaço em volta do ponto') if $t =~ /\w \.\s?\w|\w\. \w/; # "public . x" enganaria a captura do nome
  next if $t =~ /^(comment on|grant) /;
  # Com uma trava presa em tabela que existe, o resto do arquivo roda com ela: só mais ALTER, COMMENT e GRANT (rápidos).
  recusa($t, 'instrução depois de pegar trava em tabela que já existe (ponha em outra migration)') if $travou && $t !~ /^alter table /;
  if ($t =~ /^create table (if not exists )?([\w.]*)$fim/) {
    my ($se_nao_existe, $n) = ($1, nome($2, $t));
    recusa($t, 'tabela ligada a uma que já existe') if $t =~ / (?:partition of|inherits) /;
    $travou = 1 if $t =~ / references /; # a FK trava a tabela referida até o commit
    $nova{$n} = 1 unless $se_nao_existe; # IF NOT EXISTS pode não ter criado nada: a tabela não conta como nova
    next;
  }
  if ($t =~ /^create (?:unique )?index (concurrently )?(?:if not exists )?(?:[\w.]+ )?on (?:only )?([\w.]*)$fim/) {
    # shortcut: CONCURRENTLY é sempre quebra até a primeira migration assim ser ensaiada (trava consultiva do Flyway, índice INVALID).
    recusa($t, 'índice CONCURRENTLY (ainda sem ensaio no Flyway)') if $1;
    next if $nova{nome($2, $t)};
    recusa($t, 'índice em tabela que já existe');
  }
  if ($t =~ /^insert into ([\w.]*)$fim/) { next if $nova{nome($1, $t)}; recusa($t, 'INSERT em tabela que já existe (o código antigo lê as linhas novas)') }
  if ($t =~ /^alter table (?:if exists )?(?:only )?([\w.]*) (.*)$/) {
    my ($n, $resto) = (nome($1, $t), $2);
    # Tabela nova pula as conferências só antes da trava: com ela presa, o ALTER na nova também a segura (índice da FK, VALIDATE).
    if ($nova{$n} && !$travou) { $travou = 1 if $t =~ / references /; next }
    my ($nivel, $acao, @acoes) = (0, '');
    for my $c (split //, $resto) {
      $nivel++ if $c eq '('; $nivel-- if $c eq ')';
      if ($c eq ',' && $nivel == 0) { push @acoes, $acao; $acao = '' } else { $acao .= $c }
    }
    push @acoes, $acao;
    for my $ac (@acoes) {
      $ac =~ s/^ | $//g;
      if ($ac =~ /^validate constraint \w+$/) {
        # A varredura do VALIDATE não trava leitura nem escrita, mas a trava forte de um ALTER anterior no mesmo arquivo (a mesma
        # transação) ficaria presa durante ela: VALIDATE vai sozinho, numa migration seguinte.
        recusa($t, 'VALIDATE no mesmo arquivo de outro ALTER (a varredura roda com a trava presa; ponha em outra migration)') if $travou || @acoes > 1;
        next;
      }
      # NOT VALID só poupa as linhas que já existem: todo INSERT e UPDATE do código antigo passa a ser conferido.
      recusa($t, 'constraint em tabela que já existe (o código antigo passa a ser conferido por ela)') if $ac =~ /^add (?:constraint|check|foreign|primary|unique|exclude)\b/;
      if ($ac =~ /^add (?:column )?(?:if not exists )?\w+ (.*)$/) {
        my $c = $1;
        recusa($t, 'coluna com chave, FK, UNIQUE, CHECK ou GENERATED (constrói ou valida sob trava)') if $c =~ /\b(?:primary key|references|unique|check|generated)\b/;
        recusa($t, 'coluna serial (reescreve a tabela sob trava)') if $c =~ /\b(?:small|big)?serial\d?\b/;
        if ($c =~ /\bdefault\b/) {
          my ($d) = $c =~ /\bdefault (\S+(?: \S+)*?)(?= not null\b| null\b| references\b| constraint\b| collate\b|$)/;
          recusa($t, 'coluna com DEFAULT que não é literal nem now()/current_* (reescreve a tabela sob trava)') unless defined $d && $d =~ $default_ok;
        } elsif ($c =~ /\bnot null\b/) {
          recusa($t, 'coluna NOT NULL sem DEFAULT');
        }
        next;
      }
      recusa($t, 'alteração que não é aditiva');
    }
    $travou = 1;
    next;
  }
  recusa($t, 'instrução fora da lista do que é aditivo');
}
PERL

# Leitura que falha (git show) derruba o pipeline inteiro: nunca `compativel` com um arquivo faltando.
motivo="$(printf '%s\n' "${novas[@]}" | sed 's|.*/V\([0-9]*\)__.*|\1 &|' | sort -n | cut -d' ' -f2- | while IFS= read -r a; do
  printf '@@arquivo %s;\n' "${a##*/}"; git show "HEAD:$a" || exit 1; printf '\n;\n'
done | perl -e "$ANALISE" 2>&1)" || quebra "${motivo:-análise falhou}"
echo compativel
echo "migrations: compatível (${#novas[@]} nova(s), só aditivas)" >&2
