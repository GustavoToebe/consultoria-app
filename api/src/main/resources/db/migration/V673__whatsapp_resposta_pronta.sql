-- Mensagens, T-006 (docs/planos/whatsapp-conversas.md): as respostas prontas da equipe para as conversas. Texto escrito pela
-- consultoria, com variáveis como {primeiro_nome} que o app preenche. Só tabela nova. Número provisório.
CREATE TABLE whatsapp_resposta_pronta (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    titulo          varchar(60) NOT NULL,
    texto           varchar(4096) NOT NULL,
    versao          bigint NOT NULL DEFAULT 0,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    atualizado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_whatsapp_resposta_pronta_titulo ON whatsapp_resposta_pronta (consultoria_id, titulo);

ALTER TABLE whatsapp_resposta_pronta
    ADD CONSTRAINT fk_whatsapp_resposta_pronta_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
