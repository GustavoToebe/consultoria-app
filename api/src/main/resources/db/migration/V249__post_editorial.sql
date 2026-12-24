-- Editor de posts (docs/planos/videos-plano-unico-23-12.md, E7): rascunho de post ou carrossel da consultoria. Só aditiva.
-- Não tem dado de aluno: é o texto e a aparência que a equipe escreveu. A regra completa (páginas, tamanhos, cores) é da API.
-- geracao_*: a última escrita com IA. A mesma chave devolve o mesmo resultado, sem cobrar de novo.
CREATE TABLE post_editorial (
    id             uuid          PRIMARY KEY,
    consultoria_id uuid          NOT NULL,
    titulo         varchar(100)  NOT NULL,
    objetivo       varchar(200),
    publico        varchar(200),
    legenda        varchar(2200),
    documento      jsonb         NOT NULL,
    geracao_chave  uuid,
    geracao_em     timestamptz,
    geracao        jsonb,
    criado_em      timestamptz   NOT NULL DEFAULT now(),
    atualizado_em  timestamptz   NOT NULL DEFAULT now(),
    versao         bigint        NOT NULL DEFAULT 0,
    -- Chave para a FK composta da imagem: o post e a imagem nunca são de consultorias diferentes.
    CONSTRAINT uq_post_editorial_consultoria_id UNIQUE (consultoria_id, id)
);
CREATE INDEX ix_post_editorial_lista ON post_editorial (consultoria_id, atualizado_em DESC);

ALTER TABLE post_editorial ADD CONSTRAINT fk_post_editorial_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
