-- Reserva online: cada reserva feita pelo link público, da retenção temporária (PENDENTE, à espera do código do e-mail) à
-- confirmada (vira um evento na agenda do profissional e um contato no CRM). Só aditiva. Número provisório: renumerar.
CREATE TABLE reserva (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    link_id        uuid         NOT NULL,
    membro_id      uuid         NOT NULL,
    situacao       varchar(12)  NOT NULL,
    inicio         timestamptz  NOT NULL,
    fim            timestamptz  NOT NULL,
    nome           varchar(120) NOT NULL,
    whatsapp       varchar(20)  NOT NULL,
    email          varchar(254) NOT NULL,
    codigo_hash    varchar(64),                  -- código do e-mail; nulo depois de confirmada
    tentativas     smallint     NOT NULL DEFAULT 0,
    expira_em      timestamptz,                  -- fim da retenção da PENDENTE
    token_hash     varchar(64),                  -- credencial de gerenciar (só o hash)
    alteracoes     smallint     NOT NULL DEFAULT 0,
    evento_id      uuid,                         -- o horário vale o do evento; evento apagado = reserva cancelada
    inscricao_id   uuid,
    origem_hash    varchar(80)  NOT NULL,        -- IP + profissional, com sal (teto por pessoa); nunca o IP
    ciencia_texto  varchar(400) NOT NULL,        -- o aviso de privacidade mostrado; a hora e criada_em
    criada_em      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_reserva_situacao CHECK (situacao IN ('PENDENTE', 'CONFIRMADA', 'CANCELADA'))
);
CREATE INDEX ix_reserva_membro ON reserva (consultoria_id, membro_id, inicio);
CREATE INDEX ix_reserva_email ON reserva (consultoria_id, email);
CREATE INDEX ix_reserva_link ON reserva (consultoria_id, link_id);
CREATE INDEX ix_reserva_evento ON reserva (consultoria_id, evento_id) WHERE evento_id IS NOT NULL;
CREATE INDEX ix_reserva_inscricao ON reserva (consultoria_id, inscricao_id) WHERE inscricao_id IS NOT NULL;
CREATE UNIQUE INDEX ux_reserva_token ON reserva (token_hash) WHERE token_hash IS NOT NULL;

ALTER TABLE reserva
    ADD CONSTRAINT fk_reserva_link FOREIGN KEY (consultoria_id, link_id)
        REFERENCES reserva_link (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_reserva_evento FOREIGN KEY (consultoria_id, evento_id)
        REFERENCES evento_agenda (consultoria_id, id) ON DELETE SET NULL (evento_id),
    ADD CONSTRAINT fk_reserva_inscricao FOREIGN KEY (consultoria_id, inscricao_id)
        REFERENCES inscricao (consultoria_id, id) ON DELETE SET NULL (inscricao_id);
