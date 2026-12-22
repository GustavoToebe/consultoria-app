-- Assistente de IA (passo 1 a 3): FKs da tabela agente_conversa, numa migration só dela: o classificador de migrations só aceita uma instrução ALTER com FK por arquivo para sair compatível com o blue-green. Número PROVISÓRIO.

ALTER TABLE agente_conversa
    ADD CONSTRAINT fk_agente_conversa_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_agente_conversa_usuario FOREIGN KEY (consultoria_id, usuario_id) REFERENCES usuario (consultoria_id, id)
        ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_conversa_aluno FOREIGN KEY (consultoria_id, aluno_contexto_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE SET NULL (aluno_contexto_id);
