-- Reserva online: os horários de atendimento só existem para usuário da própria consultoria. Só aditiva. Vai sozinha porque
-- cada migration pode travar uma vez só uma tabela que já existe (usuario). Número provisório: renumerar no merge.
ALTER TABLE reserva_disponibilidade ADD CONSTRAINT fk_reserva_disponibilidade_membro
    FOREIGN KEY (consultoria_id, membro_id) REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
