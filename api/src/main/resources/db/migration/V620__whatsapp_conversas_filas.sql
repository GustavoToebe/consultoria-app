-- Mensagens, PR 2 (docs/planos/whatsapp-conversas.md): a caixa dos eventos do webhook e a fila de envio. Só tabelas novas.
-- Número provisório. O corpo do evento leva texto e telefone: só existe cifrado e a linha é apagada depois de processada.
CREATE TABLE whatsapp_conversas_evento (
    id               uuid PRIMARY KEY,
    consultoria_id   uuid NOT NULL,
    phone_number_id  varchar(40) NOT NULL,
    campo            varchar(30) NOT NULL,
    corpo_cifrado    text NOT NULL,
    tentativas       integer NOT NULL DEFAULT 0,
    proxima_em       timestamptz NOT NULL DEFAULT now(),
    recebido_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_whatsapp_conversas_evento_fila ON whatsapp_conversas_evento (proxima_em);

-- Uma linha enquanto a mensagem não saiu. iniciado_em é gravado ANTES da chamada à Meta: linha iniciada e não concluída é
-- resultado incerto (a mensagem vira CONFERIR) e nunca é reenviada sozinha.
CREATE TABLE whatsapp_conversas_envio (
    mensagem_id     uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    iniciado_em     timestamptz,
    proxima_em      timestamptz NOT NULL DEFAULT now(),
    criado_em       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_conversas_evento
    ADD CONSTRAINT fk_whatsapp_conversas_evento_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
ALTER TABLE whatsapp_conversas_envio
    ADD CONSTRAINT fk_whatsapp_conversas_envio_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversas_envio_mensagem FOREIGN KEY (consultoria_id, mensagem_id)
        REFERENCES whatsapp_mensagem (consultoria_id, id) ON DELETE CASCADE;
