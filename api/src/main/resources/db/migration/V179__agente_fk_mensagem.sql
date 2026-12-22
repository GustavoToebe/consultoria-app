-- Assistente de IA (passo 1 a 3): FKs da tabela agente_mensagem, numa migration só dela: o classificador de migrations só aceita uma instrução ALTER com FK por arquivo para sair compatível com o blue-green. Número PROVISÓRIO.

ALTER TABLE agente_mensagem
    ADD CONSTRAINT fk_agente_mensagem_conversa FOREIGN KEY (consultoria_id, conversa_id) REFERENCES agente_conversa (consultoria_id, id)
        ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_mensagem_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE SET NULL (aluno_id);
