-- Cadastro manual de interessado (docs/planos/interessados-crm-v2-21-12.md, Lote 1, D1): quem chega fora do link público
-- (Direct, WhatsApp, indicação presencial) é cadastrado pela equipe. origem_cadastro separa os dois nos indicadores e
-- criada_por diz quem cadastrou (nulo nas do link). As inscrições que já existem são do link (o DEFAULT).
ALTER TABLE inscricao
    ADD COLUMN origem_cadastro varchar(16) NOT NULL DEFAULT 'LINK_PUBLICO'
        CONSTRAINT ck_inscricao_origem_cadastro CHECK (origem_cadastro IN ('LINK_PUBLICO', 'MANUAL')),
    ADD COLUMN criada_por uuid,
    ADD CONSTRAINT fk_inscricao_criada_por FOREIGN KEY (consultoria_id, criada_por)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (criada_por);
