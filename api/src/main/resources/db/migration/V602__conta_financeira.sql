-- Contas do financeiro (banco, dinheiro, recebimento): só o que o saldo registrado precisa, sem agência, número nem senha.
-- Só tabela nova. Número provisório.
CREATE TABLE conta_financeira (
    id                     uuid PRIMARY KEY,
    consultoria_id         uuid NOT NULL,
    nome                   varchar(60) NOT NULL CONSTRAINT ck_conta_financeira_nome CHECK (btrim(nome) <> ''),
    tipo                   varchar(11) NOT NULL CONSTRAINT ck_conta_financeira_tipo CHECK (tipo IN ('BANCO', 'DINHEIRO', 'RECEBIMENTO')),
    saldo_inicial_centavos bigint NOT NULL,
    data_inicial           date NOT NULL,
    arquivada_em           timestamptz,
    criado_em              timestamptz NOT NULL DEFAULT now(),
    versao                 bigint NOT NULL DEFAULT 0,
    CONSTRAINT ux_conta_financeira_tenant UNIQUE (consultoria_id, id)
);

ALTER TABLE conta_financeira
    ADD CONSTRAINT fk_conta_financeira_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
