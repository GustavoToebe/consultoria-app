-- Reserva online (docs/planos/videos-plano-unico-23-12.md, E6 6B): os horários em que cada profissional atende e os
-- links públicos por tipo de atendimento. Só aditiva. Número provisório: renumerar no merge.
-- Sem GRANT: o ALTER DEFAULT PRIVILEGES de api/scripts/roles-banco.sql já dá DML ao papel do app (docs/papeis-banco.md).
CREATE TABLE reserva_disponibilidade (
    id             uuid        PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    membro_id      uuid        NOT NULL,
    fuso           varchar(40) NOT NULL,
    janelas        jsonb       NOT NULL,   -- [{dia 1..7 (segunda = 1), inicio "08:00", fim "12:00"}]
    excecoes       jsonb       NOT NULL,   -- [{de, ate}] sem atendimento
    versao         bigint      NOT NULL DEFAULT 0,
    CONSTRAINT ux_reserva_disponibilidade_membro UNIQUE (consultoria_id, membro_id)
);

CREATE TABLE reserva_link (
    id                 uuid        PRIMARY KEY,
    consultoria_id     uuid        NOT NULL,
    membro_id          uuid        NOT NULL,
    codigo             varchar(64) NOT NULL,
    nome               varchar(60) NOT NULL,
    duracao_minutos    smallint    NOT NULL,
    intervalo_minutos  smallint    NOT NULL,
    antecedencia_horas smallint    NOT NULL,
    dias_a_frente      smallint    NOT NULL,
    local              varchar(120),
    revogado_em        timestamptz,
    criado_em          timestamptz NOT NULL DEFAULT now(),
    versao             bigint      NOT NULL DEFAULT 0,
    CONSTRAINT ux_reserva_link_codigo UNIQUE (codigo),
    CONSTRAINT ux_reserva_link_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_reserva_link_duracao CHECK (duracao_minutos BETWEEN 10 AND 480),
    CONSTRAINT ck_reserva_link_intervalo CHECK (intervalo_minutos BETWEEN 0 AND 240),
    CONSTRAINT ck_reserva_link_antecedencia CHECK (antecedencia_horas BETWEEN 0 AND 720),
    CONSTRAINT ck_reserva_link_dias CHECK (dias_a_frente BETWEEN 1 AND 60)
);
CREATE INDEX ix_reserva_link_membro ON reserva_link (consultoria_id, membro_id);

ALTER TABLE reserva_link ADD CONSTRAINT fk_reserva_link_membro
    FOREIGN KEY (consultoria_id, membro_id) REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
