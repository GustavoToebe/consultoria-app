-- Google Agenda, ida e volta: o vínculo some junto com a conexão. Vai sozinha (número provisório, junto da V461) para não
-- travar a conexão na mesma transação que trava evento_agenda, e para o deploy continuar sem queda.
ALTER TABLE google_agenda_vinculo ADD CONSTRAINT fk_google_agenda_vinculo_conexao FOREIGN KEY (consultoria_id, conexao_id)
    REFERENCES google_agenda_conexao (consultoria_id, id) ON DELETE CASCADE;
