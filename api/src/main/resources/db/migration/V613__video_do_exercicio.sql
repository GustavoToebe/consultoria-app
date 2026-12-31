-- Vídeo próprio do treinador no exercício (docs/planos/video-do-treinador.md). O arquivo fica no bucket, em
-- consultorias/<consultoria>/exercicios/<id>.mp4; aqui só os metadados. Por exercício há no máximo um vídeo pronto e um envio em
-- andamento (o atual continua no ar até o novo ser confirmado). envio_id é o nome em que o aparelho grava; id é o do vídeo conferido.
CREATE TABLE exercicio_video (
    id               uuid        PRIMARY KEY,
    consultoria_id   uuid        NOT NULL,
    exercicio_id     uuid        NOT NULL,
    envio_id         uuid        NOT NULL,
    situacao         varchar(8)  NOT NULL CONSTRAINT ck_exercicio_video_situacao CHECK (situacao IN ('PENDENTE', 'OK')),
    tamanho          integer     NOT NULL CONSTRAINT ck_exercicio_video_tamanho CHECK (tamanho BETWEEN 1 AND 5242880),
    duracao_segundos smallint    NOT NULL CONSTRAINT ck_exercicio_video_duracao CHECK (duracao_segundos BETWEEN 1 AND 20),
    criado_em        timestamptz NOT NULL
);
CREATE UNIQUE INDEX ux_exercicio_video ON exercicio_video (consultoria_id, exercicio_id, situacao);
ALTER TABLE exercicio_video
    ADD CONSTRAINT fk_exercicio_video_exercicio FOREIGN KEY (consultoria_id, exercicio_id)
        REFERENCES exercicio (consultoria_id, id) ON DELETE CASCADE;
