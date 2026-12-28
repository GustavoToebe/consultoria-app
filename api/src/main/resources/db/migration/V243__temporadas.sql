-- Temporadas na gamificação (docs/planos/temporadas.md). Só aditiva: tabela nova, FK em ALTER e colunas nulas ou com DEFAULT literal.
-- temporada_aluno é o histórico: uma linha por aluno e temporada (codigo = ano * 10 + número; 20260 = Pré-temporada 2026).
-- Sem GRANT (ALTER DEFAULT PRIVILEGES). A UNIQUE já é o índice da FK composta.
CREATE TABLE temporada_aluno (
    id               uuid        PRIMARY KEY,
    consultoria_id   uuid        NOT NULL,
    aluno_id         uuid        NOT NULL,
    temporada        integer     NOT NULL,
    xp               bigint      NOT NULL,
    patente          varchar(10) NOT NULL,
    divisao          integer,
    semanas_cumpridas integer    NOT NULL,
    treinos          integer     NOT NULL,
    recordes         integer     NOT NULL,
    atualizado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_temporada_aluno UNIQUE (consultoria_id, aluno_id, temporada)
);

ALTER TABLE temporada_aluno ADD CONSTRAINT fk_temporada_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;

-- temporada: a que xp_total conta (nula = regra permanente). temporada_calculada_em: quando o motor a calculou pela última vez
-- (temporada fechada depois disso não muda mais). patente_vista_temporada: a temporada do patente_vista_xp.
-- temporada_vista: o último fim de temporada mostrado. moldura_de_temporada: o aluno usa a moldura do rank anterior.
ALTER TABLE gamificacao_aluno ADD COLUMN temporada integer;
ALTER TABLE gamificacao_aluno ADD COLUMN temporada_calculada_em timestamptz;
ALTER TABLE gamificacao_aluno ADD COLUMN patente_vista_temporada integer;
ALTER TABLE gamificacao_aluno ADD COLUMN temporada_vista integer;
ALTER TABLE gamificacao_aluno ADD COLUMN moldura_de_temporada boolean NOT NULL DEFAULT false;
