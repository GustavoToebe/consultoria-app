-- Capa da página da consultoria: uma por consultoria, opcional (sem ela a página usa a cor da marca). Só tabela nova.
CREATE TABLE vitrine_capa (
    id             uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    tamanho        integer     NOT NULL CHECK (tamanho > 0),
    atualizada_em  timestamptz NOT NULL,
    CONSTRAINT uq_vitrine_capa_consultoria UNIQUE (consultoria_id)
);

ALTER TABLE vitrine_capa ADD CONSTRAINT fk_vitrine_capa_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
