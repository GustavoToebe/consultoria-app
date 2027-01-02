-- Mensagens, PR 2 (docs/planos/whatsapp-conversas.md): a caixa dos eventos do webhook e desde quando a conexão aceita
-- mensagem. Só aditiva. A fila de envio é a V633 (uma tabela nova com FK por arquivo, senão o classificador dá quebra).
-- O corpo do evento leva texto e telefone: só existe cifrado e a linha é apagada depois de processada.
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

ALTER TABLE whatsapp_conversas_evento
    ADD CONSTRAINT fk_whatsapp_conversas_evento_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);

-- A Meta reentrega por dias: só vale o que é de depois disto. Diferente de conectada_em, não muda ao renovar o token do mesmo
-- número ainda conectado.
ALTER TABLE whatsapp_conversas_conexao ADD COLUMN recebe_desde timestamptz NOT NULL DEFAULT now();
