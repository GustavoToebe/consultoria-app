-- Oferta de um link de inscrição (E5): cada salvar grava uma versão nova, que nunca muda; a inscrição aponta a versão que a
-- pessoa viu. O modelo de treino é uma cópia do momento em que o treinador o aprovou. Sem GRANT (ALTER DEFAULT PRIVILEGES).
-- Número provisório. Só aditiva (tabela nova, índice nela e FKs no fim).
CREATE TABLE oferta_inscricao (
    id                       uuid         PRIMARY KEY,
    consultoria_id           uuid         NOT NULL,
    questionario_id          uuid         NOT NULL,
    versao                   integer      NOT NULL,
    ativa                    boolean      NOT NULL DEFAULT true,
    plano_comercial_id       uuid,
    categoria                varchar(60),
    descricao                varchar(500),
    dias_de_teste            integer,
    modelo_receita_id        uuid,
    modelo_nome              varchar(120),
    modelo_conteudo          jsonb,
    publicar_modelo          boolean      NOT NULL DEFAULT false,
    anamnese_questionario_id uuid,
    valida_ate               date,
    limite_entradas          integer,
    criada_por               uuid         NOT NULL,
    criada_em                timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_oferta_dias_de_teste CHECK (dias_de_teste BETWEEN 1 AND 90),
    CONSTRAINT ck_oferta_limite CHECK (limite_entradas BETWEEN 1 AND 10000),
    CONSTRAINT ck_oferta_modelo CHECK ((modelo_receita_id IS NULL) = (modelo_conteudo IS NULL)
        AND (NOT publicar_modelo OR modelo_conteudo IS NOT NULL))
);
CREATE UNIQUE INDEX ux_oferta_inscricao_versao ON oferta_inscricao (consultoria_id, questionario_id, versao);

ALTER TABLE oferta_inscricao ADD CONSTRAINT fk_oferta_questionario FOREIGN KEY (consultoria_id, questionario_id)
    REFERENCES questionario (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE oferta_inscricao ADD CONSTRAINT fk_oferta_plano FOREIGN KEY (consultoria_id, plano_comercial_id)
    REFERENCES plano_comercial (consultoria_id, id) ON DELETE SET NULL (plano_comercial_id);
