-- Gamificação (docs/planos/gamificacao-ranks-e-emblemas-22-12.md). NÚMERO PROVISÓRIO: a coordenadora renumera no merge.
-- Esta é só aditiva (tabelas novas, índices nelas, FK em ALTER no fim e duas colunas com DEFAULT literal), mas o lote NÃO é:
-- a V411 quebra a versão anterior, então o deploy é com parada curta, não blue-green.
-- xp_lancamento é o extrato de XP; gamificacao_aluno guarda o total e as escolhas do aluno. Sem GRANT (ALTER DEFAULT PRIVILEGES).
CREATE TABLE xp_lancamento (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    aluno_id       uuid         NOT NULL,
    origem         varchar(20)  NOT NULL,
    chave          varchar(120) NOT NULL,
    pontos         integer      NOT NULL,
    data           date         NOT NULL,
    criado_em      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_xp_lancamento UNIQUE (aluno_id, chave),
    CONSTRAINT ck_xp_lancamento_origem CHECK (origem IN ('TREINO', 'SEMANA', 'RECORDE', 'EMBLEMA'))
);
-- O ranking do mês soma o extrato da consultoria no período.
CREATE INDEX ix_xp_lancamento_mes ON xp_lancamento (consultoria_id, data, aluno_id);

CREATE TABLE gamificacao_aluno (
    aluno_id               uuid        PRIMARY KEY,
    consultoria_id         uuid        NOT NULL,
    xp_total               bigint      NOT NULL DEFAULT 0,
    sequencia_atual        integer     NOT NULL DEFAULT 0,
    sequencia_maior        integer     NOT NULL DEFAULT 0,
    folgas                 integer     NOT NULL DEFAULT 0,
    participa_do_ranking   boolean     NOT NULL DEFAULT false,
    avisar_emblemas        boolean     NOT NULL DEFAULT true,
    -- A carga inicial concede em silêncio; o app mostra uma vez "Suas conquistas foram atualizadas".
    conquistas_atualizadas boolean     NOT NULL DEFAULT false,
    atualizado_em          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_gamificacao_aluno_consultoria ON gamificacao_aluno (consultoria_id, aluno_id);

ALTER TABLE xp_lancamento ADD CONSTRAINT fk_xp_lancamento_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE gamificacao_aluno ADD CONSTRAINT fk_gamificacao_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;

ALTER TABLE consultoria ADD COLUMN gamificacao_ativa boolean NOT NULL DEFAULT true;
ALTER TABLE consultoria ADD COLUMN ranking_ativo boolean NOT NULL DEFAULT true;
