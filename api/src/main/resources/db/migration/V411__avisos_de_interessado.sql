-- Avisos de interessado (entrega 3 de Interessados CRM v3): inscrição nova, pagamento antes do aceite e resumo dos retornos. NÚMERO PROVISÓRIO.
-- A preferência de cada membro por tipo (nasce ligada) e os tipos novos da fila do push. A troca do CHECK sai como `quebra` no deploy.
ALTER TABLE usuario ADD COLUMN push_inscricao boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN push_inscricao_paga boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN push_retornos boolean NOT NULL DEFAULT true;

-- Interessados (novo, pago, retornos, troca de responsável) e aluno recebido (até 18 caracteres, cabem no varchar(20)).
ALTER TABLE push_envio DROP CONSTRAINT ck_push_envio_tipo;
ALTER TABLE push_envio ADD CONSTRAINT ck_push_envio_tipo CHECK (tipo IN ('COMPROMISSO', 'PLANO_LIBERADO',
    'ATUALIZACAO_ATENCAO', 'NOTA_NO_TREINO', 'COBRANCA_ATRASADA', 'ACESSO_PAUSADO', 'LEMBRETE_DIARIO', 'EMBLEMAS',
    'INSCRICAO_NOVA', 'INSCRICAO_PAGA', 'RETORNOS_DO_DIA', 'INSCRICAO_RECEBIDA', 'ALUNO_RECEBIDO')) NOT VALID;
ALTER TABLE push_envio VALIDATE CONSTRAINT ck_push_envio_tipo;
