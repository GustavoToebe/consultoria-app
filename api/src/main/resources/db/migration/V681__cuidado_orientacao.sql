-- Orientações da consultoria por alergia, região ou condição (A4). Começa vazia: o sistema não sugere conteúdo.
-- Só aditiva: tabela nova, sem chave para tabela que já existe.
CREATE TABLE cuidado_orientacao (
    id             uuid          PRIMARY KEY,
    consultoria_id uuid          NOT NULL,
    alvo_tipo      varchar(10)   NOT NULL,
    alvo_codigo    varchar(30)   NOT NULL,
    texto          varchar(1000),
    nivel_padrao   varchar(12),
    evitar         varchar(500),
    preferir       varchar(500),
    -- Marcas do exercício a evitar (IMPACTO, ACIMA_DA_CABECA, CARGA_NA_COLUNA), separadas por vírgula.
    evitar_marcas  varchar(60),
    alterado_por   uuid          NOT NULL,
    alterado_em    timestamptz   NOT NULL DEFAULT now(),
    versao         bigint        NOT NULL DEFAULT 0,
    CONSTRAINT ck_cuidado_orientacao_alvo CHECK (alvo_tipo IN ('ALERGENO', 'REGIAO', 'CONDICAO')),
    CONSTRAINT ck_cuidado_orientacao_nivel CHECK (nivel_padrao IN ('NAO_USAR', 'COM_CUIDADO', 'SO_INFORMAR'))
);
CREATE UNIQUE INDEX ux_cuidado_orientacao_alvo ON cuidado_orientacao (consultoria_id, alvo_tipo, alvo_codigo);
