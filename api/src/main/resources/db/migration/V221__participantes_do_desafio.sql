-- Adesão voluntária ao desafio (V220). NÚMERO PROVISÓRIO. treinos e posicao ficam nulos até o resultado ser congelado; antes disso
-- o placar é calculado das sessões concluídas (um treino por dia e sessão: não existe linha por sessão para duplicar).
CREATE TABLE comunidade_desafio_participante (
    id             uuid        PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    desafio_id     uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    aderiu_em      timestamptz NOT NULL DEFAULT now(),
    treinos        integer,
    posicao        integer,
    CONSTRAINT uq_comunidade_desafio_participante UNIQUE (desafio_id, aluno_id)
);

CREATE INDEX ix_comunidade_desafio_participante_aluno ON comunidade_desafio_participante (consultoria_id, aluno_id);

ALTER TABLE comunidade_desafio_participante
    ADD CONSTRAINT fk_desafio_participante_desafio FOREIGN KEY (consultoria_id, desafio_id)
        REFERENCES comunidade_desafio (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_desafio_participante_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
