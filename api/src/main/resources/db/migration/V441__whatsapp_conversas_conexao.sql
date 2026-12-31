-- Mensagens, PR 1 (docs/planos/whatsapp-conversas.md): a conexão do WhatsApp que CONVERSA, separada da dos avisos (V097).
-- Desligada por padrão (TREINOS_WHATSAPP_CONVERSAS_HABILITADO). Só tabela nova. Número provisório.
-- A linha sobrevive à desconexão (as conversas ficam): o token é apagado e a situação diz o porquê. O token é cifrado (AES-GCM,
-- chaves fora do banco, consultoria como dado associado) e nunca volta em resposta, log nem auditoria.
CREATE TABLE whatsapp_conversas_conexao (
    id               uuid PRIMARY KEY,
    consultoria_id   uuid NOT NULL,
    usuario_id       uuid NOT NULL,
    phone_number_id  varchar(40) NOT NULL,
    waba_id          varchar(40) NOT NULL,
    numero_exibicao  varchar(40),
    token_cifrado    text,
    situacao         varchar(12) NOT NULL DEFAULT 'CONECTADA' CONSTRAINT ck_whatsapp_conversas_conexao_situacao
                     CHECK (situacao IN ('CONECTANDO', 'TRAZENDO', 'CONECTADA', 'ATENCAO', 'DESCONECTADA', 'ERRO')),
    motivo           varchar(40),
    conectada_em     timestamptz NOT NULL DEFAULT now(),
    desconectada_em  timestamptz,
    meta_evento_em   timestamptz,
    versao           bigint NOT NULL DEFAULT 0,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    atualizado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_whatsapp_conversas_conexao_consultoria UNIQUE (consultoria_id),
    CONSTRAINT ck_whatsapp_conversas_conexao_token CHECK (situacao <> 'DESCONECTADA' OR token_cifrado IS NULL)
);

-- O número é de uma consultoria só enquanto há token; desconectado, fica livre.
CREATE UNIQUE INDEX ux_whatsapp_conversas_conexao_numero ON whatsapp_conversas_conexao (phone_number_id) WHERE token_cifrado IS NOT NULL;
-- O account_update da Meta chega só com a conta (WABA).
CREATE INDEX ix_whatsapp_conversas_conexao_waba ON whatsapp_conversas_conexao (waba_id);

ALTER TABLE whatsapp_conversas_conexao
    ADD CONSTRAINT fk_whatsapp_conversas_conexao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversas_conexao_usuario FOREIGN KEY (consultoria_id, usuario_id) REFERENCES usuario (consultoria_id, id);
