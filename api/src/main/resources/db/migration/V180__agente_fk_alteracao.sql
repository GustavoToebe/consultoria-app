-- Assistente de IA (passo 1 a 3): FKs da tabela agente_alteracao, numa migration só dela: o classificador de migrations só aceita uma instrução ALTER com FK por arquivo para sair compatível com o blue-green. Número PROVISÓRIO.

ALTER TABLE agente_alteracao
    ADD CONSTRAINT fk_agente_alteracao_mensagem FOREIGN KEY (consultoria_id, mensagem_id) REFERENCES agente_mensagem (consultoria_id, id)
        ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_alteracao_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE CASCADE;
