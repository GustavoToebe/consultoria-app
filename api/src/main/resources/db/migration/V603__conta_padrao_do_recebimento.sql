-- "Onde cai cada recebimento": uma conta padrão por forma. A conta é gravada na cobrança na baixa; mudar aqui não altera o passado.
-- Só tabela nova. Número provisório.
CREATE TABLE conta_padrao_do_recebimento (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    origem         varchar(20) NOT NULL CONSTRAINT ck_conta_padrao_origem
                   CHECK (origem IN ('OVERTRAINING_PAY', 'INFINITEPAY', 'KIWIFY', 'PIX_DIRETO', 'DINHEIRO', 'TRANSFERENCIA', 'OUTRO')),
    conta_id       uuid NOT NULL,
    CONSTRAINT ux_conta_padrao_origem UNIQUE (consultoria_id, origem)
);

ALTER TABLE conta_padrao_do_recebimento
    ADD CONSTRAINT fk_conta_padrao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_conta_padrao_conta FOREIGN KEY (consultoria_id, conta_id) REFERENCES conta_financeira (consultoria_id, id) ON DELETE CASCADE;
