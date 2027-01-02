-- Mensagens, T-005 (docs/planos/whatsapp-conversas.md): o contato pessoal que o dono do número escondeu das Mensagens. Só
-- tabela nova. A linha sai junto com a conversa (anonimização e exclusão).
CREATE TABLE whatsapp_conversa_escondida (
    conversa_id     uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    criado_em       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_conversa_escondida
    ADD CONSTRAINT fk_whatsapp_conversa_escondida_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversa_escondida_conversa FOREIGN KEY (consultoria_id, conversa_id)
        REFERENCES whatsapp_conversa (consultoria_id, id) ON DELETE CASCADE;
