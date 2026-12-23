-- Lembrete diário de registro para a aluna (docs/planos/lembrete-diario-do-ciclo.md). Número PROVISÓRIO: renumerar no merge.
-- Opt-in da própria aluna: a preferência nasce desligada. O nome da coluna e o do tipo não dizem do que é o registro (LGPD).
ALTER TABLE usuario ADD COLUMN push_lembrete_diario boolean NOT NULL DEFAULT false;

-- Tipo novo da fila do push: LEMBRETE_DIARIO (15 caracteres, cabe no varchar(20)).
ALTER TABLE push_envio DROP CONSTRAINT ck_push_envio_tipo;
ALTER TABLE push_envio ADD CONSTRAINT ck_push_envio_tipo CHECK (tipo IN ('COMPROMISSO', 'PLANO_LIBERADO',
    'ATUALIZACAO_ATENCAO', 'NOTA_NO_TREINO', 'COBRANCA_ATRASADA', 'ACESSO_PAUSADO', 'LEMBRETE_DIARIO')) NOT VALID;
ALTER TABLE push_envio VALIDATE CONSTRAINT ck_push_envio_tipo;
