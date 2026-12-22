-- Vários arquivos por exame de sangue (laudo em várias fotos), 22/12/2026 (docs/planos/exames-de-sangue-21-12.md).
-- Tabela nova, índices e cópia nela e, no fim, a FK em ALTER. NÃO é compatível com a API anterior no ar: ela ainda grava o arquivo nas
-- colunas de exame, e o que gravasse depois da cópia sumiria da tela. O LOCK espera quem está gravando e faz o classificador dizer
-- `quebra`: o deploy para a API antes de migrar. O objeto no bucket passa a ter o id do ARQUIVO
-- (consultorias/<consultoria>/exames/<arquivo>.pdf|jpg). O original que já existia usa o id do exame, por isso a cópia o repete: a
-- chave não muda. As colunas exame.arquivo_tipo e exame.arquivo_tamanho ficam sem uso (remover é outra migration, depois do deploy).
-- Sem o nome que a pessoa deu ao arquivo: pode trazer o nome dela.
CREATE TABLE exame_arquivo (
    id             uuid        PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    exame_id       uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    tipo           varchar(10) NOT NULL,
    tamanho        integer     NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_exame_arquivo_tipo CHECK (tipo IN ('PDF', 'JPEG')),
    CONSTRAINT ck_exame_arquivo_tamanho CHECK (tamanho > 0)
);
CREATE INDEX ix_exame_arquivo_exame ON exame_arquivo (consultoria_id, exame_id, criado_em);
CREATE INDEX ix_exame_arquivo_aluno ON exame_arquivo (consultoria_id, aluno_id);

LOCK TABLE exame IN SHARE MODE;
INSERT INTO exame_arquivo (id, consultoria_id, exame_id, aluno_id, tipo, tamanho, criado_em)
    SELECT id, consultoria_id, id, aluno_id, arquivo_tipo, arquivo_tamanho, criado_em FROM exame WHERE arquivo_tipo IS NOT NULL;

ALTER TABLE exame_arquivo ADD CONSTRAINT fk_exame_arquivo_exame FOREIGN KEY (consultoria_id, exame_id)
    REFERENCES exame (consultoria_id, id) ON DELETE CASCADE;
