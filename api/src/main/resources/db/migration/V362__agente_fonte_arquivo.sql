-- Over, A1 Fontes: bytes temporários, só de imagem e PDF escaneado, apagados ao terminar a leitura ou em 24 h. Número PROVISÓRIO.
-- Só aditiva.
CREATE TABLE agente_fonte_arquivo (
    fonte_id       uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    tipo_de_midia  varchar(20) NOT NULL,
    bytes          bytea NOT NULL,
    criado_em      timestamptz NOT NULL
);
CREATE INDEX ix_agente_fonte_arquivo_criado ON agente_fonte_arquivo (consultoria_id, criado_em);

ALTER TABLE agente_fonte_arquivo
    ADD CONSTRAINT fk_agente_fonte_arquivo_fonte FOREIGN KEY (consultoria_id, fonte_id)
        REFERENCES agente_fonte (consultoria_id, id) ON DELETE CASCADE;
