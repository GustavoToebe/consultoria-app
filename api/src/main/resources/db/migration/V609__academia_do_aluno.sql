-- Academia do aluno na conta dele (carga e bateria, PR 2): anilhas, pesos soltos, halteres e o equipamento escolhido por
-- exercício. Uma linha por aluno; a versão sobe a cada mudança aceita, e é por ela que a edição divergente vira conflito.
CREATE TABLE academia_do_aluno (
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    versao         integer     NOT NULL,
    cadastro       jsonb       NOT NULL,
    alterado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_academia_do_aluno PRIMARY KEY (consultoria_id, aluno_id)
);
ALTER TABLE academia_do_aluno
    ADD CONSTRAINT fk_academia_do_aluno_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
