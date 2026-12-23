-- Domínio de e-mail próprio da consultoria (docs/planos/contato-da-consultoria.md, C8). Número PROVISÓRIO: renumerar no merge.
-- Aditiva (blue-green): tabela nova e, no fim, a FK em ALTER. Uma linha por consultoria; o domínio é único no banco inteiro
-- (uma consultoria nunca usa o de outra). `registros` são os registros DNS que o provedor pede: não são segredo.
CREATE TABLE consultoria_dominio_email (
    id                    uuid         PRIMARY KEY,
    consultoria_id        uuid         NOT NULL,
    dominio               varchar(253) NOT NULL,
    endereco              varchar(64)  NOT NULL,
    resend_id             varchar(80)  NOT NULL,
    situacao              varchar(12)  NOT NULL,
    registros             jsonb        NOT NULL,
    verificacao_pedida_em timestamptz,
    criado_em             timestamptz  NOT NULL DEFAULT now(),
    atualizado_em         timestamptz  NOT NULL DEFAULT now(),
    versao                bigint       NOT NULL DEFAULT 0,
    CONSTRAINT ux_dominio_email_consultoria UNIQUE (consultoria_id),
    CONSTRAINT ux_dominio_email_dominio UNIQUE (dominio),
    CONSTRAINT ck_dominio_email_minusculo CHECK (dominio = lower(dominio)),
    CONSTRAINT ck_dominio_email_situacao CHECK (situacao IN ('PENDENTE', 'VERIFICADO', 'FALHOU'))
);

ALTER TABLE consultoria_dominio_email ADD CONSTRAINT fk_dominio_email_consultoria FOREIGN KEY (consultoria_id)
    REFERENCES consultoria (id) ON DELETE CASCADE;
