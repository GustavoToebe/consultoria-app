-- Mensagens, PR 2 (docs/planos/whatsapp-conversas.md): a fila de envio. Só tabela nova, com as FKs no fim.
-- Uma linha enquanto a mensagem não saiu. iniciado_em é gravado ANTES da chamada à Meta: linha iniciada e não concluída é
-- resultado incerto (a mensagem vira CONFERIR) e nunca é reenviada sozinha.
CREATE TABLE whatsapp_conversas_envio (
    mensagem_id     uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    iniciado_em     timestamptz,
    proxima_em      timestamptz NOT NULL DEFAULT now(),
    criado_em       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_conversas_envio
    ADD CONSTRAINT fk_whatsapp_conversas_envio_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversas_envio_mensagem FOREIGN KEY (consultoria_id, mensagem_id)
        REFERENCES whatsapp_mensagem (consultoria_id, id) ON DELETE CASCADE;
