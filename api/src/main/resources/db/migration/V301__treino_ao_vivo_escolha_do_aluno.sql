-- "Treinando agora": quando o aluno desligou, só para ele, o acompanhamento ao vivo pela equipe. Nulo = ligado (o padrão).
-- Número provisório: renumerar no merge.
ALTER TABLE aluno ADD COLUMN treino_ao_vivo_desligado_em timestamptz;
