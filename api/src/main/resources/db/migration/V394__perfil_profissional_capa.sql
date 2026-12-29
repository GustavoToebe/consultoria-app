-- Capa da página do profissional, 1:1 e opcional (sem ela a página usa a cor da consultoria). Mesmo molde da foto (V291).
CREATE TABLE perfil_profissional_capa (
    perfil_id      uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    tamanho        integer     NOT NULL CHECK (tamanho > 0),
    atualizada_em  timestamptz NOT NULL
);

ALTER TABLE perfil_profissional_capa ADD CONSTRAINT fk_perfil_profissional_capa FOREIGN KEY (consultoria_id, perfil_id)
    REFERENCES perfil_profissional (consultoria_id, id) ON DELETE CASCADE;
