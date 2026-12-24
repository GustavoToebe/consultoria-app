-- Campeonatos de marca com vídeo (docs/planos/campeonatos.md), sobre os desafios da comunidade (V218 e V219).
-- Só aditiva (blue-green): tabela nova, índices nela, as FKs dela num ALTER e colunas nulas ou com DEFAULT literal nas que existem.
-- Os desafios que já existem viram CONSTANCIA pelo DEFAULT. Sem CHECK nas tabelas antigas: quem valida é o serviço.
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE campeonato_tentativa;
--   ALTER TABLE comunidade_desafio DROP COLUMN tipo, DROP COLUMN exercicio_id, DROP COLUMN exercicio_nome, DROP COLUMN criterio,
--     DROP COLUMN carga_definida_kg, DROP COLUMN tentativas_maximas, DROP COLUMN placar_escondido, DROP COLUMN separa_por_sexo;
--   ALTER TABLE comunidade_desafio_participante DROP COLUMN mostrar_video, DROP COLUMN categoria, DROP COLUMN posicao_categoria,
--     DROP COLUMN marca_carga_kg, DROP COLUMN marca_repeticoes, DROP COLUMN marca_tentativa_id;
--   DELETE FROM flyway_schema_history WHERE version = '240';
-- id nasce no aparelho (reenviar não duplica). video_id nasce no servidor e nomeia o objeto do bucket; nulo = vídeo já removido.
CREATE TABLE campeonato_tentativa (
    id                    uuid         PRIMARY KEY,
    consultoria_id        uuid         NOT NULL,
    desafio_id            uuid         NOT NULL,
    aluno_id              uuid         NOT NULL,
    carga_kg              numeric(6,2) NOT NULL,
    repeticoes            integer      NOT NULL,
    video_id              uuid,
    tamanho               integer      NOT NULL,
    content_type          varchar(30)  NOT NULL,
    duracao_segundos      integer      NOT NULL,
    situacao              varchar(12)  NOT NULL,
    criada_em             timestamptz  NOT NULL DEFAULT now(),
    enviada_em            timestamptz,
    decidida_em           timestamptz,
    decidida_por          uuid,
    carga_validada_kg     numeric(6,2),
    repeticoes_validadas  integer,
    motivo                varchar(30),
    observacao            varchar(300),
    CONSTRAINT uq_campeonato_tentativa_video UNIQUE (video_id),
    CONSTRAINT ck_campeonato_tentativa_situacao CHECK (situacao IN ('ENVIANDO', 'AGUARDANDO', 'VALIDADA', 'RECUSADA')),
    CONSTRAINT ck_campeonato_tentativa_motivo CHECK (motivo IN
        ('AMPLITUDE_INCOMPLETA', 'CARGA_NAO_APARECE', 'VIDEO_CORTADO', 'TEVE_AJUDA', 'EXERCICIO_DIFERENTE')),
    CONSTRAINT ck_campeonato_tentativa_valores CHECK (carga_kg >= 0 AND repeticoes >= 1),
    CONSTRAINT ck_campeonato_tentativa_validada CHECK (situacao <> 'VALIDADA'
        OR (carga_validada_kg IS NOT NULL AND repeticoes_validadas IS NOT NULL)),
    CONSTRAINT ck_campeonato_tentativa_recusada CHECK (situacao <> 'RECUSADA' OR motivo IS NOT NULL)
);

CREATE INDEX ix_campeonato_tentativa_desafio ON campeonato_tentativa (consultoria_id, desafio_id);
CREATE INDEX ix_campeonato_tentativa_aluno ON campeonato_tentativa (consultoria_id, aluno_id);
CREATE UNIQUE INDEX ux_campeonato_tentativa_envio ON campeonato_tentativa (desafio_id, aluno_id) WHERE situacao = 'ENVIANDO';
CREATE INDEX ix_campeonato_tentativa_fila ON campeonato_tentativa (consultoria_id, enviada_em) WHERE situacao = 'AGUARDANDO';

ALTER TABLE campeonato_tentativa
    ADD CONSTRAINT fk_campeonato_tentativa_desafio FOREIGN KEY (consultoria_id, desafio_id)
        REFERENCES comunidade_desafio (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_campeonato_tentativa_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;

ALTER TABLE comunidade_desafio
    ADD COLUMN tipo               varchar(12) NOT NULL DEFAULT 'CONSTANCIA',
    ADD COLUMN exercicio_id       uuid,
    ADD COLUMN exercicio_nome     varchar(120),
    ADD COLUMN criterio           varchar(12),
    ADD COLUMN carga_definida_kg  numeric(6,2),
    ADD COLUMN tentativas_maximas integer,
    ADD COLUMN placar_escondido   boolean NOT NULL DEFAULT false,
    ADD COLUMN separa_por_sexo    boolean NOT NULL DEFAULT false;

ALTER TABLE comunidade_desafio_participante
    ADD COLUMN mostrar_video      boolean NOT NULL DEFAULT false,
    ADD COLUMN categoria          varchar(10),
    ADD COLUMN posicao_categoria  integer,
    ADD COLUMN marca_carga_kg     numeric(6,2),
    ADD COLUMN marca_repeticoes   integer,
    ADD COLUMN marca_tentativa_id uuid;
