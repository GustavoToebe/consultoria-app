-- Foto do profissional, 1:1, no banco como a do item da vitrine: JPEG já regravado sem metadados.
CREATE TABLE perfil_profissional_foto (
    perfil_id      uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    tamanho        integer     NOT NULL CHECK (tamanho > 0),
    atualizada_em  timestamptz NOT NULL
);

ALTER TABLE perfil_profissional_foto ADD CONSTRAINT fk_perfil_profissional_foto FOREIGN KEY (consultoria_id, perfil_id)
    REFERENCES perfil_profissional (consultoria_id, id) ON DELETE CASCADE;
