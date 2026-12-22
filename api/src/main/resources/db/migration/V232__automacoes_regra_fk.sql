-- Automações: a regra pertence a uma consultoria. Separada da V230 pelo mesmo motivo da V231 (classificar-migrations.sh).
-- NÚMERO PROVISÓRIO: a coordenadora renumera no merge junto com a V230 e a V231.
ALTER TABLE automacao_regra
    ADD CONSTRAINT fk_automacao_regra_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
