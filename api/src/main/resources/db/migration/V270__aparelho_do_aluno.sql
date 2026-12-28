-- Cadastro do aparelho do aluno, sincronizado entre os celulares (E1, 1C). O id é gerado no celular; a versão sobe a cada
-- mudança aceita, e é por ela que a edição divergente vira conflito. `cadastro` = apelido, ajustes, posições e arquivamento;
-- a última montagem de cada exercício não é gravada aqui: sai das séries registradas. Número provisório: renumerar no merge.
CREATE TABLE aparelho_do_aluno (
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    id             varchar(64) NOT NULL,
    versao         integer     NOT NULL,
    cadastro       jsonb       NOT NULL,
    alterado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_aparelho_do_aluno PRIMARY KEY (consultoria_id, aluno_id, id)
);
ALTER TABLE aparelho_do_aluno
    ADD CONSTRAINT fk_aparelho_do_aluno_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;

-- Anilhas que compõem o adicional da carga extra (E1, 1B): [{"kg":1.25,"quantidade":2}]; nulo = adicional digitado.
ALTER TABLE execucao_serie ADD COLUMN carga_adicional_anilhas jsonb;
