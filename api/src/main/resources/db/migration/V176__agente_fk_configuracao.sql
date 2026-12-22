-- Assistente de IA (passo 1 a 3): FKs da tabela agente_configuracao, numa migration só dela: o classificador de migrations só aceita uma instrução ALTER com FK por arquivo para sair compatível com o blue-green. Número PROVISÓRIO.

ALTER TABLE agente_configuracao
    ADD CONSTRAINT fk_agente_configuracao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
