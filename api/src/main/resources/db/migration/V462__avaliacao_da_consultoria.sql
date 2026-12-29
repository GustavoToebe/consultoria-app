-- Avaliação da consultoria pelo aluno, para a página pública: uma por aluno, escrita e retirada só por ele. A consultoria pode ocultar o
-- texto e escolher a ordem; a nota é do aluno e não tem como ela mudar nem apagar. "exibicao" é como o aluno aparece.
-- No aluno, duas colunas do "sim" para as fotos de antes e depois na página (nula = não autorizou) e se o rosto pode aparecer.
-- Tabela nova e colunas aditivas. Sem GRANT (ALTER DEFAULT PRIVILEGES). Número provisório.
CREATE TABLE avaliacao_da_consultoria (
    id             uuid PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    aluno_id       uuid         NOT NULL,
    nota           integer      NOT NULL,
    texto          varchar(600),
    publicar       boolean      NOT NULL,
    exibicao       varchar(10)  NOT NULL,
    texto_oculto   boolean      NOT NULL DEFAULT false,
    ordem          integer,
    criada_em      timestamptz  NOT NULL DEFAULT now(),
    atualizada_em  timestamptz  NOT NULL DEFAULT now(),
    versao         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_avaliacao_da_consultoria_aluno UNIQUE (consultoria_id, aluno_id),
    CONSTRAINT ck_avaliacao_da_consultoria_nota CHECK (nota BETWEEN 1 AND 5),
    CONSTRAINT ck_avaliacao_da_consultoria_exibicao CHECK (exibicao IN ('NOME', 'INICIAIS', 'ANONIMO'))
);

ALTER TABLE avaliacao_da_consultoria ADD CONSTRAINT fk_avaliacao_da_consultoria_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;

ALTER TABLE aluno
    ADD COLUMN fotos_na_pagina_em timestamptz,
    ADD COLUMN rosto_na_pagina    boolean NOT NULL DEFAULT false;
