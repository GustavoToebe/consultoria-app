-- Transferência entre contas: um registro só, com as duas pontas; nunca é receita nem despesa (por isso fora de
-- lancamento_financeiro). "pedido_id" impede o clique repetido. Só tabela nova. Número provisório.
CREATE TABLE transferencia_financeira (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    origem_id      uuid NOT NULL,
    destino_id     uuid NOT NULL,
    valor_centavos bigint NOT NULL CONSTRAINT ck_transferencia_valor CHECK (valor_centavos > 0),
    data           date NOT NULL,
    descricao      varchar(120),
    pedido_id      uuid NOT NULL,
    criado_por     uuid,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    versao         bigint NOT NULL DEFAULT 0,
    CONSTRAINT ck_transferencia_pontas CHECK (origem_id <> destino_id),
    CONSTRAINT ux_transferencia_pedido UNIQUE (consultoria_id, pedido_id)
);
CREATE INDEX ix_transferencia_data ON transferencia_financeira (consultoria_id, data DESC);
CREATE INDEX ix_transferencia_origem ON transferencia_financeira (consultoria_id, origem_id);
CREATE INDEX ix_transferencia_destino ON transferencia_financeira (consultoria_id, destino_id);

ALTER TABLE transferencia_financeira
    ADD CONSTRAINT fk_transferencia_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_transferencia_origem FOREIGN KEY (consultoria_id, origem_id) REFERENCES conta_financeira (consultoria_id, id),
    ADD CONSTRAINT fk_transferencia_destino FOREIGN KEY (consultoria_id, destino_id) REFERENCES conta_financeira (consultoria_id, id),
    ADD CONSTRAINT fk_transferencia_criado_por FOREIGN KEY (consultoria_id, criado_por)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (criado_por);
