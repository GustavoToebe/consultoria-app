-- Gamificação, a parte que quebra (deploy com parada curta): o texto da conquista passa a vir do catálogo (Emblema) e entra o
-- "visto". NÚMERO PROVISÓRIO. As conquistas já gravadas mantêm a chave em `tipo` e nascem vistas.
ALTER TABLE conquista_aluno DROP COLUMN titulo, DROP COLUMN descricao, DROP COLUMN icone, ADD COLUMN visto_em timestamptz;
UPDATE conquista_aluno SET visto_em = conquistada_em;

-- Tipo novo da fila do push: EMBLEMAS.
ALTER TABLE push_envio DROP CONSTRAINT ck_push_envio_tipo;
ALTER TABLE push_envio ADD CONSTRAINT ck_push_envio_tipo CHECK (tipo IN ('COMPROMISSO', 'PLANO_LIBERADO',
    'ATUALIZACAO_ATENCAO', 'NOTA_NO_TREINO', 'COBRANCA_ATRASADA', 'ACESSO_PAUSADO', 'LEMBRETE_DIARIO', 'EMBLEMAS')) NOT VALID;
ALTER TABLE push_envio VALIDATE CONSTRAINT ck_push_envio_tipo;
