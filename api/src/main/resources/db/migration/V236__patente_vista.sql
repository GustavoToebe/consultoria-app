-- Comemoração de patente: o XP em que começa a maior patente/divisão que o aluno já viu comemorada. Só aditiva.
-- Nulo = linha anterior à coluna: o motor grava a patente que o aluno já tinha, antes de mudar o XP (ninguém comemora o antigo).
ALTER TABLE gamificacao_aluno ADD COLUMN patente_vista_xp bigint;
