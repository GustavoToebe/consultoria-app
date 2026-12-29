-- Mensagens: cada mensagem de uma conversa. O texto é dado sensível e só existe cifrado. Reação é uma mensagem com
-- responde_a_id_meta; editada e apagada são datas. id_meta e id_aparelho não se repetem na consultoria (idempotência).
-- Só tabela nova. Número provisório.
CREATE TABLE whatsapp_mensagem (
    id                  uuid PRIMARY KEY,
    consultoria_id      uuid NOT NULL,
    conversa_id         uuid NOT NULL,
    origem              varchar(8) NOT NULL CONSTRAINT ck_whatsapp_mensagem_origem
                        CHECK (origem IN ('CONTATO', 'APP', 'CELULAR', 'AVISO')),
    importada           boolean NOT NULL DEFAULT false,
    autor_id            uuid,
    tipo                varchar(14) NOT NULL CONSTRAINT ck_whatsapp_mensagem_tipo
                        CHECK (tipo IN ('TEXTO', 'IMAGEM', 'VIDEO', 'AUDIO', 'DOCUMENTO', 'FIGURINHA', 'LOCALIZACAO', 'CONTATO',
                                        'REACAO', 'MODELO', 'NAO_SUPORTADA')),
    situacao            varchar(12) NOT NULL CONSTRAINT ck_whatsapp_mensagem_situacao
                        CHECK (situacao IN ('RECEBIDA', 'ENVIANDO', 'ENVIADA', 'ENTREGUE', 'LIDA', 'NAO_ENVIADA', 'CONFERIR')),
    motivo              varchar(40),
    texto_cifrado       text,
    id_meta             varchar(255),
    id_aparelho         uuid,
    responde_a_id_meta  varchar(255),
    enviada_em          timestamptz NOT NULL,
    editada_em          timestamptz,
    apagada_em          timestamptz,
    criado_em           timestamptz NOT NULL DEFAULT now(),
    atualizado_em       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_whatsapp_mensagem_consultoria_id UNIQUE (consultoria_id, id)
);

CREATE UNIQUE INDEX ux_whatsapp_mensagem_meta ON whatsapp_mensagem (consultoria_id, id_meta) WHERE id_meta IS NOT NULL;
CREATE UNIQUE INDEX ux_whatsapp_mensagem_aparelho ON whatsapp_mensagem (consultoria_id, id_aparelho) WHERE id_aparelho IS NOT NULL;
CREATE INDEX ix_whatsapp_mensagem_conversa ON whatsapp_mensagem (consultoria_id, conversa_id, enviada_em DESC, id DESC);

ALTER TABLE whatsapp_mensagem
    ADD CONSTRAINT fk_whatsapp_mensagem_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_mensagem_conversa FOREIGN KEY (consultoria_id, conversa_id)
        REFERENCES whatsapp_conversa (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_whatsapp_mensagem_autor FOREIGN KEY (consultoria_id, autor_id) REFERENCES usuario (consultoria_id, id);
