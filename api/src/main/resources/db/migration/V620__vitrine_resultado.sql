-- Antes e depois da página da consultoria: a imagem é desenhada no servidor a partir de duas fotos do aluno que autorizou e fica no
-- banco. Os ids das fotos de origem servem para apagar o resultado quando uma delas é excluída. "com_rosto": o rosto pode aparecer
-- nesta imagem; se o aluno desliga o rosto, ela some. "antes_em" é o dia da foto mais antiga: só aparece se o aluno já era maior
-- nesse dia. Nada de medida e a data não vai à página: só o intervalo em dias. Só tabela nova.
CREATE TABLE vitrine_resultado (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid        NOT NULL,
    aluno_id        uuid        NOT NULL,
    antes_foto_id   uuid        NOT NULL,
    depois_foto_id  uuid        NOT NULL,
    antes_em        date        NOT NULL,
    intervalo_dias  integer     NOT NULL CHECK (intervalo_dias > 0),
    com_rosto       boolean     NOT NULL,
    ordem           integer     NOT NULL,
    jpeg            bytea       NOT NULL,
    tamanho         integer     NOT NULL CHECK (tamanho > 0),
    criado_em       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_vitrine_resultado_fotos UNIQUE (consultoria_id, antes_foto_id, depois_foto_id)
);
CREATE INDEX ix_vitrine_resultado_aluno ON vitrine_resultado (consultoria_id, aluno_id);

ALTER TABLE vitrine_resultado ADD CONSTRAINT fk_vitrine_resultado_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
