-- Mensagens, T-007 (docs/planos/whatsapp-conversas.md): o "state" do cadastro pela Meta, de uso único, do mesmo usuário e
-- consultoria. Só o hash. Só tabela nova. Número provisório.
CREATE TABLE whatsapp_conversas_cadastro (
    state_hash      varchar(64) PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    usuario_id      uuid NOT NULL,
    expira_em       timestamptz NOT NULL,
    usado_em        timestamptz,
    criado_em       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_whatsapp_conversas_cadastro_validade ON whatsapp_conversas_cadastro (consultoria_id, expira_em);

ALTER TABLE whatsapp_conversas_cadastro
    ADD CONSTRAINT fk_whatsapp_conversas_cadastro_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversas_cadastro_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
