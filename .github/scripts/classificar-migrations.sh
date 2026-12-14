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
# Regra expand/contract (AGENTS.md, item "Migration nova"): no mesmo deploy só o que é aditivo; remover, renomear, mudar tipo,
# SET NOT NULL, índice sem CONCURRENTLY em tabela que já existe e mexer em dado vão para um deploy seguinte, como `quebra`.
# É uma lista do que é permitido: instrução fora dela é `quebra`. NA DÚVIDA É SEMPRE `quebra` (a API antiga para antes, como sempre foi).
set -uo pipefail
SQL=api/src/main/resources/db/migration
JAVA=api/src/main/java/db/migration

plataforma() { git show "$1:api/pom.xml" | sed -n '/<parent>/,/<\/parent>/p' | sed -n 's|.*<version>\(.*\)</version>.*|\1|p' | head -1; }
# A mesma conta que o passo "Tag e rótulo de migration" sempre fez (a maior das duas pastas pelo número, mais a versão da plataforma).
rotulo() {
  local m
  m="$(git ls-tree --name-only "$1" -- "$SQL/" "$JAVA/" | sed 's|.*/||' | grep -E '^V[0-9]+__' | sort -t_ -k1.2,1n | tail -1)"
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
  if [[ "$arq" =~ ^$SQL/V[0-9]+__[^/]*\.sql\.conf$ ]]; then continue; fi # configuração do script (executeInTransaction=false)
  [[ "$arq" =~ ^$SQL/V[0-9]+__[^/]*\.sql$ ]] || quebra "$arq: só migration SQL versionada é conferida (Java, callback e outros não)"
  novas+=("$arq")
done <<< "$mudancas"

# Analisa as novas em ordem de versão, numa leitura só: tabela criada numa migration conta como nova nas seguintes.
read -r -d '' ANALISE <<'PERL'
my $s = do { local $/; <STDIN> };
# Comentários, literais e corpos $tag$...$tag$ saem numa passada só, na ordem em que aparecem: o que está dentro de um não abre o
# outro. Identificador entre aspas vira palavra própria (qid_...), para "drop" não se passar por comando.
# shortcut: comentário /* */ aninhado (o Postgres aceita) não é tratado; se aparecer, a análise erra para o lado de quebra ou vê texto de comentário.
$s =~ s{(\b[eE]'(?:[^'\\]|\\.|'')*')|('(?:[^']|'')*')|(--[^\n]*)|(/\*.*?\*/)|(\$(\w*)\$.*?\$\6\$)|"((?:[^"]|"")*)"}{
  defined $1 || defined $2 ? "''" : defined $5 ? ' $$ ' : defined $7 ? do { my $q = lc $7; $q =~ s/\W/_/g; " qid_$q " } : ' '
}gse;
my %nova; my $arquivo = '?'; my $travou = 0; # $travou: o arquivo já alterou tabela que existe (a trava fica até o commit)
sub nome { my $n = lc shift; $n =~ s/^public\.//; $n }
sub recusa { my ($t, $m) = @_; print "$arquivo: $m: " . substr($t, 0, 90) . "\n"; exit 1 }
for my $st (split /;/, $s) {
  my $t = lc $st; $t =~ s/\s+/ /g; $t =~ s/^ | $//g;
  next if $t eq '';
  if ($st =~ /^\s*\@\@arquivo (\S+)/) { $arquivo = $1; $travou = 0; next }
  next if $t =~ /^(set|comment on|grant) /;
  if ($t =~ /^create table (?:if not exists )?([\w.]+)/) {
    recusa($t, 'tabela ligada a uma que já existe') if $t =~ / partition of /;
    $travou = 1 if $t =~ / references /; # a FK trava a tabela referida até o commit
    $nova{nome($1)} = 1; next;
  }
  if ($t =~ /^create (?:unique )?index (concurrently )?(?:if not exists )?(?:[\w.]+ )?on (?:only )?([\w.]+)/) {
    next if $1 || $nova{nome($2)};
    recusa($t, 'índice sem CONCURRENTLY em tabela que já existe');
  }
  if ($t =~ /^insert into ([\w.]+)/) { next if $nova{nome($1)}; recusa($t, 'INSERT em tabela que já existe (o código antigo lê as linhas novas)') }
  if ($t =~ /^alter table (?:if exists )?(?:only )?([\w.]+) (.*)$/) {
    next if $nova{nome($1)};
    my ($resto, $nivel, $acao, @acoes) = ($2, 0, '');
    for my $c (split //, $resto) {
      $nivel++ if $c eq '('; $nivel-- if $c eq ')';
      if ($c eq ',' && $nivel == 0) { push @acoes, $acao; $acao = '' } else { $acao .= $c }
    }
    push @acoes, $acao;
    for my $ac (@acoes) {
      $ac =~ s/^ | $//g;
      next if $ac =~ /^add (?:constraint \w+ )?(?:check|foreign key)\b.* not valid$/;
      if ($ac =~ /^validate constraint \w+$/) {
        # A varredura do VALIDATE não trava leitura nem escrita, mas a trava forte de um ALTER anterior no mesmo arquivo (a mesma
        # transação) ficaria presa durante ela: VALIDATE vai sozinho, numa migration seguinte.
        recusa($t, 'VALIDATE no mesmo arquivo de outro ALTER (a varredura roda com a trava presa; ponha em outra migration)') if $travou || @acoes > 1;
        next;
      }
      recusa($t, 'constraint que valida a tabela inteira sob trava (use NOT VALID e VALIDATE)') if $ac =~ /^add (?:constraint|check|foreign|primary|unique|exclude)\b/;
      if ($ac =~ /^add (?:column )?(?:if not exists )?\w+ (.*)$/) {
        my $c = $1;
        recusa($t, 'coluna com chave, UNIQUE, CHECK ou GENERATED (constrói ou valida sob trava)') if $c =~ /\b(?:primary key|unique|check|generated)\b/;
        recusa($t, 'coluna com DEFAULT volátil (reescreve a tabela sob trava)')
          if $c =~ /\b(?:small|big)?serial\d?\b/ || $c =~ /\bdefault\b.*\b(?:gen_random_uuid|uuid_generate_v\w*|random|clock_timestamp|statement_timestamp|timeofday|nextval)\s*\(/;
        recusa($t, 'coluna NOT NULL sem DEFAULT') if $c =~ /\bnot null\b/ && $c !~ /\bdefault\b/;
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

motivo="$(for a in $(printf '%s\n' "${novas[@]}" | sed 's|.*/V\([0-9]*\)__.*|\1 &|' | sort -n | cut -d' ' -f2-); do
  printf '@@arquivo %s;\n' "${a##*/}"; git show "HEAD:$a"; printf '\n;\n'
done | perl -e "$ANALISE" 2>&1)" || quebra "${motivo:-análise falhou}"
echo compativel
echo "migrations: compatível (${#novas[@]} nova(s), só aditivas)" >&2
