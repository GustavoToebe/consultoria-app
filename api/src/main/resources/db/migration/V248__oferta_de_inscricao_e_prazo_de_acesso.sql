-- E5 dos vídeos (docs/planos/videos-plano-unico-23-12.md): oferta de um link de inscrição e prazo de acesso do aluno.
-- Só aditiva (tabela nova, índice nela, FKs em ALTER e colunas nulas no fim). Número V245 reservado pelo coordenador.
-- Cada salvar da oferta grava uma versão nova, que nunca muda; a inscrição aponta a versão que a pessoa viu. O modelo de
-- treino é uma cópia do momento em que o treinador o aprovou. Sem GRANT (ALTER DEFAULT PRIVILEGES).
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
-- plano_comercial_id sem FK de propósito: plano apagado ou arquivado fecha o link (404), nunca vira "escolha o plano".

-- Prazo de acesso (teste ou liberação por fora), com o último dia inclusivo. Contrato criado depois de
-- acesso_definido_em substitui o prazo, então a conversão não precisa mexer no Financeiro.
ALTER TABLE aluno ADD COLUMN acesso_ate date;
ALTER TABLE aluno ADD COLUMN acesso_origem varchar(10);
ALTER TABLE aluno ADD COLUMN acesso_definido_em timestamptz;
-- Versão da oferta por onde a inscrição entrou.
ALTER TABLE inscricao ADD COLUMN oferta_id uuid;
