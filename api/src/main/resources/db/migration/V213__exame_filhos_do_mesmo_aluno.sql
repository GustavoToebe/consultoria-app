-- Exames de sangue, 22/12/2026 (docs/planos/exames-de-sangue-21-12.md). Número PROVISÓRIO: renumerar no merge com a main.
-- O aluno_id de marcador e arquivo passa a ser o do exame, garantido pelo banco (antes só a API copiava), e saem as colunas do
-- arquivo único, sem uso desde a V185. `quebra` no classificador (constraint e DROP em tabela que existe): o deploy para a API antes.
ALTER TABLE exame ADD CONSTRAINT uq_exame_consultoria_id_aluno UNIQUE (consultoria_id, id, aluno_id);

ALTER TABLE exame_marcador DROP CONSTRAINT fk_exame_marcador_exame,
    ADD CONSTRAINT fk_exame_marcador_exame FOREIGN KEY (consultoria_id, exame_id, aluno_id)
        REFERENCES exame (consultoria_id, id, aluno_id) ON DELETE CASCADE;

ALTER TABLE exame_arquivo DROP CONSTRAINT fk_exame_arquivo_exame,
    ADD CONSTRAINT fk_exame_arquivo_exame FOREIGN KEY (consultoria_id, exame_id, aluno_id)
        REFERENCES exame (consultoria_id, id, aluno_id) ON DELETE CASCADE;

ALTER TABLE exame DROP CONSTRAINT ck_exame_arquivo, DROP COLUMN arquivo_tipo, DROP COLUMN arquivo_tamanho;
