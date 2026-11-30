-- Tags do aluno: a cor deixa a paleta fechada de 10 nomes (V119) e passa a ser hex livre '#RRGGBB', sempre em maiúsculas (o serviço
-- normaliza). Cada nome vira o hex da bolinha do tema claro do app; valor desconhecido vira CINZA (#6B7280). O UPDATE vem antes do
-- CHECK novo e não toca em quem já é hex. A coluna continua varchar(20) (cabe os 7 caracteres).
ALTER TABLE tag_aluno DROP CONSTRAINT IF EXISTS ck_tag_aluno_cor;
UPDATE tag_aluno SET cor = CASE cor
        WHEN 'CINZA' THEN '#6B7280'
        WHEN 'VERMELHO' THEN '#D92D20'
        WHEN 'LARANJA' THEN '#D9570E'
        WHEN 'AMBAR' THEN '#B07200'
        WHEN 'VERDE' THEN '#1F8F55'
        WHEN 'VERDE_AGUA' THEN '#138A7E'
        WHEN 'CIANO' THEN '#00799E'
        WHEN 'AZUL' THEN '#2B6CD0'
        WHEN 'ROXO' THEN '#9B3FC4'
        WHEN 'ROSA' THEN '#C02E93'
        ELSE '#6B7280' END
 WHERE cor !~ '^#[0-9A-F]{6}$';
ALTER TABLE tag_aluno ADD CONSTRAINT ck_tag_aluno_cor CHECK (cor ~ '^#[0-9A-F]{6}$');
