-- Automações (22/12/2026; docs/planos/registro-e-acompanhamento-21-12.md, passo 3A). NÚMERO PROVISÓRIO: a coordenadora renumera no
-- merge. Só aditiva (blue-green): tabelas novas, índices nelas e, no fim, a FK em ALTER. Regra nasce desligada: nada é enviado até
-- o treinador ativar. Uma entrega por (regra, aluno, ocorrência): é o "o mesmo aviso não sai duas vezes", mesmo com duas instâncias.
-- `texto` leva o primeiro nome do aluno e a resposta é texto livre dele: nunca em log; a anonimização apaga as linhas do aluno.
CREATE TABLE automacao_regra (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    nome           varchar(80)  NOT NULL,
    evento         varchar(20)  NOT NULL,
    dias           integer,
    dia_da_semana  integer,
    hora           integer      NOT NULL,
    modo           varchar(10)  NOT NULL,
    publico        varchar(10)  NOT NULL,
    tag_id         uuid,
    alunos         uuid[]       NOT NULL,
    texto          varchar(500) NOT NULL,
    ativa          boolean      NOT NULL DEFAULT false,
    ativada_em     timestamptz,
    versao         bigint       NOT NULL DEFAULT 0,
    criada_em      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ux_automacao_regra_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_automacao_regra_evento CHECK (evento IN ('SEM_TREINO', 'BOAS_VINDAS', 'TREINO_CONCLUIDO', 'PERGUNTA_SEMANAL', 'ANIVERSARIO')),
    CONSTRAINT ck_automacao_regra_dias CHECK ((evento = 'SEM_TREINO') = (dias IS NOT NULL) AND (dias IS NULL OR dias BETWEEN 1 AND 365)),
    CONSTRAINT ck_automacao_regra_dia CHECK ((evento = 'PERGUNTA_SEMANAL') = (dia_da_semana IS NOT NULL)
        AND (dia_da_semana IS NULL OR dia_da_semana BETWEEN 1 AND 7)),
    CONSTRAINT ck_automacao_regra_hora CHECK (hora BETWEEN 8 AND 20),
    CONSTRAINT ck_automacao_regra_modo CHECK (modo IN ('REVISAR', 'AUTOMATICO')),
    CONSTRAINT ck_automacao_regra_publico CHECK (publico IN ('TODOS', 'TAG', 'ALUNOS'))
);

CREATE TABLE automacao_entrega (
    id                  uuid          PRIMARY KEY,
    consultoria_id      uuid          NOT NULL,
    regra_id            uuid          NOT NULL,
    aluno_id            uuid          NOT NULL,
    ocorrencia          varchar(60)   NOT NULL,
    situacao            varchar(12)   NOT NULL,
    texto               varchar(1000) NOT NULL,
    aguarda_equipe      boolean       NOT NULL DEFAULT false,
    lida_pelo_aluno_em  timestamptz,
    criada_em           timestamptz   NOT NULL DEFAULT now(),
    enviada_em          timestamptz,
    resolvida_por       uuid,
    CONSTRAINT ux_automacao_entrega_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ux_automacao_entrega_ocorrencia UNIQUE (consultoria_id, regra_id, aluno_id, ocorrencia),
    -- IGNORADA: a linha de base das boas-vindas (quem já tinha entrado antes de ativar); nunca aparece em tela.
    CONSTRAINT ck_automacao_entrega_situacao CHECK (situacao IN ('PENDENTE', 'ENVIADA', 'MANUAL', 'DESCARTADA', 'CANCELADA', 'IGNORADA'))
);
CREATE INDEX ix_automacao_entrega_situacao ON automacao_entrega (consultoria_id, situacao, criada_em DESC);
CREATE INDEX ix_automacao_entrega_aluno ON automacao_entrega (consultoria_id, aluno_id, enviada_em DESC);

CREATE TABLE automacao_resposta (
    id             uuid          PRIMARY KEY,
    consultoria_id uuid          NOT NULL,
    entrega_id     uuid          NOT NULL,
    do_aluno       boolean       NOT NULL,
    autor_id       uuid          NOT NULL,
    texto          varchar(1000) NOT NULL,
    criada_em      timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX ix_automacao_resposta_entrega ON automacao_resposta (consultoria_id, entrega_id, criada_em);

ALTER TABLE automacao_entrega
    ADD CONSTRAINT fk_automacao_entrega_regra FOREIGN KEY (consultoria_id, regra_id)
        REFERENCES automacao_regra (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_automacao_entrega_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
