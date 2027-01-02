-- Mensagens, T-003 (docs/planos/whatsapp-conversas.md): o arquivo de uma mensagem. Os bytes ficam no bucket privado, na chave
-- consultorias/<consultoria>/mensagens/<id>; aqui só tipo, tamanho e o nome do arquivo, cifrado. Só tabela nova, com as FKs no fim.
-- Apagada a mensagem (anonimização, conta excluída, conversa apagada), a linha fica sem mensagem_id e É a fila de remoção do
-- objeto: nenhum caminho de apagar deixa arquivo para trás no bucket.
CREATE TABLE whatsapp_midia (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    mensagem_id     uuid,
    situacao        varchar(6) NOT NULL CONSTRAINT ck_whatsapp_midia_situacao CHECK (situacao IN ('BAIXAR', 'ENVIAR', 'PRONTA')),
    tipo_mime       varchar(100) NOT NULL,
    bytes           bigint NOT NULL DEFAULT 0,
    nome_cifrado    text,
    id_meta         varchar(100),
    tentativas      integer NOT NULL DEFAULT 0,
    proxima_em      timestamptz NOT NULL DEFAULT now(),
    criado_em       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_whatsapp_midia_mensagem UNIQUE (consultoria_id, mensagem_id)
);

-- O que o job procura: falta baixar, falta o arquivo do app ou falta apagar.
CREATE INDEX ix_whatsapp_midia_pendente ON whatsapp_midia (proxima_em) WHERE situacao <> 'PRONTA' OR mensagem_id IS NULL;

ALTER TABLE whatsapp_midia
    ADD CONSTRAINT fk_whatsapp_midia_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_midia_mensagem FOREIGN KEY (consultoria_id, mensagem_id)
        REFERENCES whatsapp_mensagem (consultoria_id, id) ON DELETE SET NULL (mensagem_id);
