-- Perfil profissional público (E6A de docs/planos/videos-plano-unico-23-12.md): quem atende, separado da marca da consultoria.
-- Um por membro da equipe, publicado só por escolha dele. Só tabelas novas: aditiva. Sem GRANT (ALTER DEFAULT PRIVILEGES).
-- O CHECK é a rede do banco; a regra completa (tamanhos, UF, o que falta para publicar) é da API.
CREATE TABLE perfil_profissional (
    id                         uuid PRIMARY KEY,
    consultoria_id             uuid         NOT NULL,
    usuario_id                 uuid         NOT NULL,
    codigo_publico             varchar(64)  NOT NULL,
    publicado                  boolean      NOT NULL DEFAULT false,
    nome_publico               varchar(120) NOT NULL,
    apresentacao               varchar(1000),
    formacao                   varchar(500),
    especialidades             varchar(200),
    -- Sem acento e em minúsculas, como a busca compara (Buscas.semAcento).
    especialidades_busca       varchar(200),
    atende_online              boolean      NOT NULL DEFAULT false,
    atende_presencial          boolean      NOT NULL DEFAULT false,
    cidade                     varchar(80),
    cidade_busca               varchar(80),
    uf                         varchar(2),
    preco_mensal_centavos      bigint,
    mostrar_planos             boolean      NOT NULL DEFAULT false,
    avaliacao_inicial          varchar(200),
    whatsapp                   varchar(20),
    registro_profissional      varchar(40),
    -- Verificação do registro: as quatro juntas ou nenhuma. "por" é o código da sessão de suporte que conferiu.
    registro_verificado_em     date,
    registro_verificado_ate    date,
    registro_verificado_fonte  varchar(200),
    registro_verificado_por    uuid,
    criado_em                  timestamptz  NOT NULL DEFAULT now(),
    atualizado_em              timestamptz  NOT NULL DEFAULT now(),
    versao                     bigint       NOT NULL DEFAULT 0,
    CONSTRAINT uq_perfil_profissional_usuario UNIQUE (consultoria_id, usuario_id),
    CONSTRAINT uq_perfil_profissional_codigo UNIQUE (codigo_publico),
    CONSTRAINT uq_perfil_profissional_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_perfil_profissional_preco CHECK (preco_mensal_centavos IS NULL
        OR preco_mensal_centavos BETWEEN 1 AND 100000000),
    CONSTRAINT ck_perfil_profissional_atendimento CHECK (NOT publicado OR atende_online OR atende_presencial),
    CONSTRAINT ck_perfil_profissional_verificacao CHECK (
        num_nonnulls(registro_verificado_em, registro_verificado_ate, registro_verificado_fonte, registro_verificado_por) IN (0, 4))
);
CREATE INDEX ix_perfil_profissional_busca ON perfil_profissional (uf, cidade_busca) WHERE publicado;

-- Foto do profissional, 1:1, no banco como a do item da vitrine: JPEG já regravado sem metadados.
CREATE TABLE perfil_profissional_foto (
    perfil_id      uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    jpeg           bytea       NOT NULL,
    tamanho        integer     NOT NULL CHECK (tamanho > 0),
    atualizada_em  timestamptz NOT NULL,
    CONSTRAINT fk_perfil_profissional_foto FOREIGN KEY (consultoria_id, perfil_id)
        REFERENCES perfil_profissional (consultoria_id, id) ON DELETE CASCADE
);

ALTER TABLE perfil_profissional ADD CONSTRAINT fk_perfil_profissional_usuario FOREIGN KEY (consultoria_id, usuario_id)
    REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
