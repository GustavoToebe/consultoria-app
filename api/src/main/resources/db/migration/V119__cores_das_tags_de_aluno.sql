-- Tags do aluno: a paleta passa de 5 para 10 cores (CINZA, VERMELHO, LARANJA, AMBAR, VERDE, VERDE_AGUA, CIANO, AZUL, ROXO, ROSA;
-- docs/planos/tags-de-aluno.md). CIANO e AZUL continuam; as 3 que saem viram a mais próxima da nova paleta: INDIGO -> AZUL,
-- VIOLETA -> ROXO, MAGENTA -> ROSA. O UPDATE vem antes do CHECK novo e roda sem efeito se não houver tag com os códigos antigos.
ALTER TABLE tag_aluno DROP CONSTRAINT IF EXISTS ck_tag_aluno_cor;
UPDATE tag_aluno SET cor = CASE cor WHEN 'INDIGO' THEN 'AZUL' WHEN 'VIOLETA' THEN 'ROXO' ELSE 'ROSA' END
 WHERE cor IN ('INDIGO', 'VIOLETA', 'MAGENTA');
ALTER TABLE tag_aluno ADD CONSTRAINT ck_tag_aluno_cor CHECK (cor IN
    ('CINZA', 'VERMELHO', 'LARANJA', 'AMBAR', 'VERDE', 'VERDE_AGUA', 'CIANO', 'AZUL', 'ROXO', 'ROSA'));
