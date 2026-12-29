-- Resultados (antes e depois) da página da consultoria: a imagem é desenhada no servidor a partir de duas fotos do aluno que autorizou,
-- e fica no banco como a foto do item da vitrine. Os ids das fotos de origem servem para apagar o resultado quando uma delas é excluída.
-- Nada de data nem de medida: só o intervalo em dias entre as duas. Capa da página: uma por consultoria, opcional.
-- Só tabelas novas. Número provisório.
CREATE TABLE vitrine_resultado (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid        NOT NULL,
    aluno_id        uuid        NOT NULL,
    antes_foto_id   uuid        NOT NULL,
    depois_foto_id  uuid        NOT NULL,
    intervalo_dias  integer     NOT NULL CHECK (intervalo_dias > 0),
    ordem           integer     NOT NULL,
    jpeg            bytea       NOT NULL,
    tamanho         integer     NOT NULL CHECK (tamanho > 0),
    criado_em       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_vitrine_resultado_fotos UNIQUE (consultoria_id, antes_foto_id, depois_foto_id)
);
CREATE INDEX ix_vitrine_resultado_aluno ON vitrine_resultado (consultoria_id, aluno_id);

CREATE TABLE vitrine_capa (
    id             uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    tamanho        integer     NOT NULL CHECK (tamanho > 0),
    atualizada_em  timestamptz NOT NULL,
    CONSTRAINT uq_vitrine_capa_consultoria UNIQUE (consultoria_id)
);

ALTER TABLE vitrine_resultado ADD CONSTRAINT fk_vitrine_resultado_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE vitrine_capa ADD CONSTRAINT fk_vitrine_capa_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
