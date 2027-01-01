-- Materiais dos Posts que vêm da Central (contrato v1, 6.11; docs/planos/posts-materiais-e-estilos.md, parte 4). Número provisório.
-- Só aditiva: duas tabelas novas e a FK num ALTER no fim. Tabelas globais, sem consultoria_id: o material é o mesmo para todas
-- e o treinador só lê. Não há dado de consultoria nem de aluno. Os bytes ficam no bucket (materiais/<material>/<arquivo>).
CREATE TABLE material (
    id uuid PRIMARY KEY,
    titulo varchar(120) NOT NULL,
    tipo varchar(20) NOT NULL,
    legenda varchar(2200),
    -- Datas de Brasília, as duas inclusive.
    aparece_de date,
    aparece_ate date,
    publicado_em timestamptz NOT NULL,
    -- Nulo enquanto os arquivos não foram todos copiados para o bucket: o material não aparece.
    copiado_em timestamptz,
    -- Sumiu do retrato da Central: fica oculto até os objetos saírem do bucket, e então a linha sai.
    encerrado_em timestamptz,
    CONSTRAINT ck_material_tipo CHECK (tipo IN ('VIDEO', 'ARTE', 'PAPEL_DE_PAREDE', 'LOGO'))
);

CREATE TABLE material_arquivo (
    id uuid PRIMARY KEY,
    material_id uuid NOT NULL,
    formato varchar(12) NOT NULL,
    tipo_de_conteudo varchar(40) NOT NULL,
    tamanho integer NOT NULL,
    CONSTRAINT uq_material_arquivo_formato UNIQUE (material_id, formato)
);

ALTER TABLE material_arquivo ADD CONSTRAINT fk_material_arquivo_material FOREIGN KEY (material_id) REFERENCES material (id) ON DELETE CASCADE;
