-- Separada da V222: depois de um ALTER com FK o mesmo arquivo não leva constraint em outra tabela (classificar-migrations.sh).
ALTER TABLE automacao_resposta
    ADD CONSTRAINT fk_automacao_resposta_entrega FOREIGN KEY (consultoria_id, entrega_id)
        REFERENCES automacao_entrega (consultoria_id, id) ON DELETE CASCADE;
