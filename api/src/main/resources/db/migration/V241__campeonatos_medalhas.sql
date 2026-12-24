-- Medalhas dos campeonatos de marca (docs/planos/campeonatos.md). Ficam para sempre no perfil: sem ligação com o campeonato
-- (excluir o grupo apaga os desafios dele e não leva a medalha). Saem na anonimização do aluno.
-- Só aditiva; separada da V240 porque o classificador de blue-green aceita uma tabela nova com FK por arquivo.
--
-- Para desfazer: DROP TABLE campeonato_medalha; DELETE FROM flyway_schema_history WHERE version = '241';
CREATE TABLE campeonato_medalha (
    id             uuid        PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    desafio_id     uuid        NOT NULL,
    titulo         varchar(80) NOT NULL,
    data           date        NOT NULL,
    posicao        integer     NOT NULL,
    categoria      varchar(10) NOT NULL,
    CONSTRAINT uq_campeonato_medalha UNIQUE (desafio_id, aluno_id),
    CONSTRAINT ck_campeonato_medalha_posicao CHECK (posicao BETWEEN 1 AND 3),
    CONSTRAINT ck_campeonato_medalha_categoria CHECK (categoria IN ('GERAL', 'MASCULINO', 'FEMININO'))
);

CREATE INDEX ix_campeonato_medalha_aluno ON campeonato_medalha (consultoria_id, aluno_id);

ALTER TABLE campeonato_medalha
    ADD CONSTRAINT fk_campeonato_medalha_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
