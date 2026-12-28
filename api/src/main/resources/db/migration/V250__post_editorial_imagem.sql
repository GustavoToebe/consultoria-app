-- Imagens de fundo dos posts (E7), no banco como a foto da vitrine: JPEG já regravado sem metadados. Só aditiva.
-- Apagar o post apaga as imagens; a que nenhuma página usa sai no salvar seguinte, um dia depois do envio.
CREATE TABLE post_editorial_imagem (
    id             uuid        PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    post_id        uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    criada_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_post_editorial_imagem_post ON post_editorial_imagem (consultoria_id, post_id);

ALTER TABLE post_editorial_imagem ADD CONSTRAINT fk_post_editorial_imagem_post FOREIGN KEY (consultoria_id, post_id)
    REFERENCES post_editorial (consultoria_id, id) ON DELETE CASCADE;
