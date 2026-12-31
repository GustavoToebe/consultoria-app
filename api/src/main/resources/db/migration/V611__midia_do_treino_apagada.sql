-- Mídia do treino que o aluno apaga: a linha fica, com a data preenchida, e o mesmo id não grava de novo.
ALTER TABLE sessao_midia ADD COLUMN apagada_em timestamptz;
