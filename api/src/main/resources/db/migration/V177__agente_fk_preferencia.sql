-- Assistente de IA (passo 1 a 3): FKs da tabela agente_preferencia, numa migration só dela: o classificador de migrations só aceita uma instrução ALTER com FK por arquivo para sair compatível com o blue-green. Número PROVISÓRIO.

ALTER TABLE agente_preferencia
    ADD CONSTRAINT fk_agente_preferencia_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_agente_preferencia_autor FOREIGN KEY (consultoria_id, criado_por) REFERENCES usuario (consultoria_id, id)
        ON DELETE SET NULL (criado_por);
