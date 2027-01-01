-- Avaliação da consultoria pelo aluno, para a página pública: uma por aluno, escrita e retirada só por ele. O texto nasce fora da
-- página: a consultoria escolhe quais aparecem e em que ordem, mas a nota é do aluno e não tem como ela mudar nem apagar.
-- "exibicao" é como o aluno aparece. Tabela nova. Sem GRANT (ALTER DEFAULT PRIVILEGES).
CREATE TABLE avaliacao_da_consultoria (
    id             uuid PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    aluno_id       uuid         NOT NULL,
    nota           integer      NOT NULL,
    texto          varchar(600),
    publicar       boolean      NOT NULL,
    exibicao       varchar(10)  NOT NULL,
    texto_escolhido boolean     NOT NULL DEFAULT false,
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
