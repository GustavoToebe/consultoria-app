-- Blocos do formulário por consultoria, coleta pedida ao aluno (revisada antes de entrar no histórico) e fotos por vista.
-- NÚMERO PROVISÓRIO: renumerar no merge. Tabelas novas (FKs no fim), só aditiva.
-- Dado sensível (LGPD): medidas, observação e foto nunca em log nem na auditoria; anonimizar e excluir a conta apagam.
-- Do código do convite externo só fica o hash.
CREATE TABLE avaliacao_configuracao (
    id             uuid PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    medidas        varchar(600) NOT NULL,
    vistas         varchar(120) NOT NULL,
    unidade        varchar(3)   NOT NULL,
    video_url      varchar(500),
    instrucoes     varchar(1000),
    versao         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT ux_avaliacao_configuracao_consultoria UNIQUE (consultoria_id),
    CONSTRAINT ck_avaliacao_configuracao_unidade CHECK (unidade IN ('CM', 'POL'))
);

CREATE TABLE avaliacao_coleta (
    id                          uuid PRIMARY KEY,
    consultoria_id              uuid         NOT NULL,
    aluno_id                    uuid         NOT NULL,
    situacao                    varchar(12)  NOT NULL,
    medidas                     varchar(600) NOT NULL,
    vistas                      varchar(120) NOT NULL,
    unidade                     varchar(3)   NOT NULL,
    instrucoes                  varchar(1000),
    video_url                   varchar(500),
    disponivel_em               date         NOT NULL,
    anamnese_id                 uuid,
    data                        date,
    braco_direito_cm            numeric(4, 1),
    braco_esquerdo_cm           numeric(4, 1),
    peitoral_cm                 numeric(4, 1),
    cintura_cm                  numeric(4, 1),
    abdomen_cm                  numeric(4, 1),
    quadril_cm                  numeric(4, 1),
    coxa_direita_cm             numeric(4, 1),
    coxa_esquerda_cm            numeric(4, 1),
    panturrilha_direita_cm      numeric(4, 1),
    panturrilha_esquerda_cm     numeric(4, 1),
    pescoco_cm                  numeric(4, 1),
    ombro_cm                    numeric(4, 1),
    braco_direito_contraido_cm  numeric(4, 1),
    braco_esquerdo_contraido_cm numeric(4, 1),
    antebraco_direito_cm        numeric(4, 1),
    antebraco_esquerdo_cm       numeric(4, 1),
    punho_direito_cm            numeric(4, 1),
    punho_esquerdo_cm           numeric(4, 1),
    tornozelo_direito_cm        numeric(4, 1),
    tornozelo_esquerdo_cm       numeric(4, 1),
    observacao                  varchar(1000),
    codigo_hash                 varchar(64),
    codigo_expira_em            timestamptz,
    tentativas                  integer      NOT NULL DEFAULT 0,
    avaliacao_id                uuid,
    versao                      bigint       NOT NULL DEFAULT 0,
    criado_em                   timestamptz  NOT NULL DEFAULT now(),
    criado_por                  uuid         NOT NULL,
    enviado_em                  timestamptz,
    resolvido_em                timestamptz,
    resolvido_por               uuid,
    CONSTRAINT ux_avaliacao_coleta_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_avaliacao_coleta_situacao CHECK (situacao IN ('PEDIDA', 'ENVIADA', 'INCORPORADA', 'RECUSADA', 'CANCELADA')),
    CONSTRAINT ck_avaliacao_coleta_unidade CHECK (unidade IN ('CM', 'POL')),
    -- O código do convite só existe enquanto a coleta espera o aluno.
    CONSTRAINT ck_avaliacao_coleta_codigo CHECK (codigo_hash IS NULL OR situacao = 'PEDIDA')
);
CREATE UNIQUE INDEX ux_avaliacao_coleta_aberta ON avaliacao_coleta (consultoria_id, aluno_id) WHERE situacao IN ('PEDIDA', 'ENVIADA');
CREATE UNIQUE INDEX ux_avaliacao_coleta_codigo ON avaliacao_coleta (codigo_hash) WHERE codigo_hash IS NOT NULL;
CREATE INDEX ix_avaliacao_coleta_aluno ON avaliacao_coleta (consultoria_id, aluno_id, criado_em DESC);

CREATE TABLE avaliacao_foto (
    id             uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    coleta_id      uuid,
    avaliacao_id   uuid,
    vista          varchar(20) NOT NULL,
    tamanho        integer     NOT NULL,
    criada_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_avaliacao_foto_destino CHECK (num_nonnulls(coleta_id, avaliacao_id) >= 1),
    CONSTRAINT ck_avaliacao_foto_vista CHECK (vista IN ('FRENTE', 'COSTAS', 'LADO_DIREITO', 'LADO_ESQUERDO', 'FRENTE_CONTRAIDA', 'COSTAS_CONTRAIDA'))
);
CREATE INDEX ix_avaliacao_foto_aluno ON avaliacao_foto (consultoria_id, aluno_id);
CREATE INDEX ix_avaliacao_foto_avaliacao ON avaliacao_foto (avaliacao_id);
CREATE INDEX ix_avaliacao_foto_coleta ON avaliacao_foto (coleta_id);

ALTER TABLE avaliacao_configuracao
    ADD CONSTRAINT fk_avaliacao_configuracao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
ALTER TABLE avaliacao_coleta
    ADD CONSTRAINT fk_avaliacao_coleta_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id);
ALTER TABLE avaliacao_foto
    ADD CONSTRAINT fk_avaliacao_foto_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id),
    ADD CONSTRAINT fk_avaliacao_foto_coleta FOREIGN KEY (consultoria_id, coleta_id) REFERENCES avaliacao_coleta (consultoria_id, id),
    ADD CONSTRAINT fk_avaliacao_foto_avaliacao FOREIGN KEY (consultoria_id, avaliacao_id) REFERENCES avaliacao_fisica (consultoria_id, id);
