-- Resultado do contato com o interessado (entrega 5 de Interessados CRM v3). NÚMERO PROVISÓRIO.
-- Só aditiva: tabela nova, sem FK no CREATE, índices e um único ALTER com as FKs (o classificador exige).
CREATE TABLE inscricao_contato (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    inscricao_id   uuid NOT NULL,
    ciclo          int NOT NULL,
    canal          varchar(12) NOT NULL CHECK (canal IN ('WHATSAPP', 'LIGACAO', 'PRESENCIAL')),
    resultado      varchar(16) NOT NULL CHECK (resultado IN ('RESPONDEU', 'NAO_RESPONDEU')),
    autor_id       uuid,
    pedido_id      uuid NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_inscricao_contato_pedido UNIQUE (consultoria_id, pedido_id)
);
CREATE INDEX ix_inscricao_contato ON inscricao_contato (consultoria_id, inscricao_id, criado_em);
CREATE INDEX ix_inscricao_contato_periodo ON inscricao_contato (consultoria_id, criado_em);

ALTER TABLE inscricao_contato
    ADD CONSTRAINT fk_inscricao_contato_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_inscricao_contato_inscricao FOREIGN KEY (consultoria_id, inscricao_id)
        REFERENCES inscricao (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_inscricao_contato_autor FOREIGN KEY (consultoria_id, autor_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (autor_id);
