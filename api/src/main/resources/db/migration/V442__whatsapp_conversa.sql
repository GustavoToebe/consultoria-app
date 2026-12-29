-- Mensagens: uma conversa por contato e por número conectado. phone_number_id e dono_id ficam na linha para trocar de número ou de
-- administrador não entregar a conversa sem cadastro de um a outro. A Meta pode omitir o telefone e identificar o contato só pelo
-- user_id (BSUID). Só tabela nova. Número provisório.
CREATE TABLE whatsapp_conversa (
    id                    uuid PRIMARY KEY,
    consultoria_id        uuid NOT NULL,
    phone_number_id       varchar(40) NOT NULL,
    dono_id               uuid NOT NULL,
    contato_telefone      varchar(20),
    contato_usuario_meta  varchar(160),
    contato_nome          varchar(200),
    aluno_id              uuid,
    inscricao_id          uuid,
    nao_lidas             integer NOT NULL DEFAULT 0,
    ultima_mensagem_em    timestamptz,
    ultima_recebida_em    timestamptz,
    arquivada_em          timestamptz,
    versao                bigint NOT NULL DEFAULT 0,
    criado_em             timestamptz NOT NULL DEFAULT now(),
    atualizado_em         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_whatsapp_conversa_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_whatsapp_conversa_contato CHECK (contato_telefone IS NOT NULL OR contato_usuario_meta IS NOT NULL),
    CONSTRAINT ck_whatsapp_conversa_vinculo CHECK (aluno_id IS NULL OR inscricao_id IS NULL),
    CONSTRAINT ck_whatsapp_conversa_nao_lidas CHECK (nao_lidas >= 0)
);

CREATE UNIQUE INDEX ux_whatsapp_conversa_telefone ON whatsapp_conversa (consultoria_id, phone_number_id, contato_telefone)
    WHERE contato_telefone IS NOT NULL;
CREATE UNIQUE INDEX ux_whatsapp_conversa_usuario_meta ON whatsapp_conversa (consultoria_id, phone_number_id, contato_usuario_meta)
    WHERE contato_usuario_meta IS NOT NULL;
CREATE INDEX ix_whatsapp_conversa_lista ON whatsapp_conversa (consultoria_id, ultima_mensagem_em DESC, id DESC);
CREATE INDEX ix_whatsapp_conversa_aluno ON whatsapp_conversa (consultoria_id, aluno_id) WHERE aluno_id IS NOT NULL;
CREATE INDEX ix_whatsapp_conversa_inscricao ON whatsapp_conversa (consultoria_id, inscricao_id) WHERE inscricao_id IS NOT NULL;

-- Desfazer uma importação apaga o aluno e a retenção apaga o interessado: a conversa fica, sem o vínculo.
ALTER TABLE whatsapp_conversa
    ADD CONSTRAINT fk_whatsapp_conversa_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversa_dono FOREIGN KEY (consultoria_id, dono_id) REFERENCES usuario (consultoria_id, id),
    ADD CONSTRAINT fk_whatsapp_conversa_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE SET NULL (aluno_id),
    ADD CONSTRAINT fk_whatsapp_conversa_inscricao FOREIGN KEY (consultoria_id, inscricao_id) REFERENCES inscricao (consultoria_id, id)
        ON DELETE SET NULL (inscricao_id);
