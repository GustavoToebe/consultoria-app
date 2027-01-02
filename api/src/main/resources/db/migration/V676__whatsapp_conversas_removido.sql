-- Mensagens (docs/planos/whatsapp-conversas.md): quem foi removido (anonimização, "Excluir minha conta", "Apagar conversa"), para
-- o histórico do celular não o trazer de volta. Só o hash com chave do telefone ou do id de usuário: o número não é guardado.
-- Só tabela nova. Número provisório.
CREATE TABLE whatsapp_conversas_removido (
    consultoria_id  uuid NOT NULL,
    marca           varchar(64) NOT NULL,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (consultoria_id, marca)
);

ALTER TABLE whatsapp_conversas_removido
    ADD CONSTRAINT fk_whatsapp_conversas_removido_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
