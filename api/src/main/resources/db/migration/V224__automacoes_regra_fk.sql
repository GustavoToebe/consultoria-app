-- Automações: a regra pertence a uma consultoria. Separada da V222 pelo mesmo motivo da V223 (classificar-migrations.sh).
ALTER TABLE automacao_regra
    ADD CONSTRAINT fk_automacao_regra_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
