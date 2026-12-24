-- Over, reforma de segurança, passo 5 (docs/planos/seguranca-over.md). Número PROVISÓRIO: renumerar no merge. Só aditiva: tabela
-- nova, índice e, no fim, a FK. Crédito de IA reservado por uma leitura em andamento (importação, editores e laudo): a linha sai no
-- acerto; se o processo morrer no meio, o crédito volta ao saldo depois do prazo. Só números e datas.
CREATE TABLE agente_reserva_leitura (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    reserva_mensal bigint NOT NULL,
    reserva_avulso bigint NOT NULL,
    reserva_ciclo  date NOT NULL,
    criado_em      timestamptz NOT NULL,
    CONSTRAINT ck_agente_reserva_leitura_valores CHECK (reserva_mensal >= 0 AND reserva_avulso >= 0)
);
CREATE INDEX ix_agente_reserva_leitura_consultoria ON agente_reserva_leitura (consultoria_id, criado_em);

ALTER TABLE agente_reserva_leitura
    ADD CONSTRAINT fk_agente_reserva_leitura_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE;
