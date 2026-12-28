-- Meta de peso do aluno em kg; nulo = sem meta em kg. Dado sensível (LGPD). Sem CHECK: a faixa é conferida na API.
ALTER TABLE aluno ADD COLUMN meta_do_peso_kg numeric(5,2);
