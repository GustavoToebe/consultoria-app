-- A anamnese passa a alimentar a profissão do aluno: o destino novo entra no CHECK das alterações do cadastro (a V070
-- foi a última a refazê-lo). Só alarga a lista. NOT VALID, como na V067 e na V070: não relê as linhas antigas.
ALTER TABLE anamnese_pendencia DROP CONSTRAINT IF EXISTS ck_anamnese_pendencia_destino;
ALTER TABLE anamnese_pendencia ADD CONSTRAINT ck_anamnese_pendencia_destino
    CHECK (destino IN ('PESO', 'OBJETIVO', 'CPF', 'TELEFONE', 'ENDERECO', 'SEXO', 'DATA_NASCIMENTO', 'PROFISSAO')) NOT VALID;
