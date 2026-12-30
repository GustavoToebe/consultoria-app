-- Link enviado ao e-mail para retirar a avaliação sem entrar no app (acesso desativado). Uma linha de avaliação tem no máximo um link:
-- gerar outro troca o hash e apagar a avaliação leva o link junto. Só o SHA-256 do token fica no banco. Só colunas nulas e índice na
-- tabela criada em V632.
ALTER TABLE avaliacao_da_consultoria
    ADD COLUMN retirada_hash      varchar(64),
    ADD COLUMN retirada_expira_em timestamptz;
CREATE UNIQUE INDEX ux_avaliacao_da_consultoria_retirada ON avaliacao_da_consultoria (retirada_hash) WHERE retirada_hash IS NOT NULL;
