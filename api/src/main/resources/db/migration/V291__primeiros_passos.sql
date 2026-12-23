-- Primeiros passos do Início do treinador (22/12, docs/planos/primeiros-passos-22-12.md). O "feito" sai do dado real; aqui
-- fica só o que não tem dado: o que alguém da equipe já conferiu (vale para a consultoria toda) e o DISPENSADO (vale só para
-- a pessoa). Sem texto livre nem dado pessoal; as linhas somem com o usuário (cascade).
-- Sem GRANT: o ALTER DEFAULT PRIVILEGES de api/scripts/roles-banco.sql já dá DML ao papel do app (docs/papeis-banco.md).
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE primeiros_passos_marca;
--   DELETE FROM flyway_schema_history WHERE version = '291';
CREATE TABLE primeiros_passos_marca (
    consultoria_id uuid        NOT NULL,
    usuario_id     uuid        NOT NULL,
    marca          varchar(20) NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_primeiros_passos_marca PRIMARY KEY (usuario_id, marca),
    CONSTRAINT ck_primeiros_passos_marca CHECK (marca IN ('DISPENSADO', 'VER_COMO_ALUNO', 'FREQUENCIA', 'ACESSO', 'METODOLOGIA', 'ALIMENTOS'))
);
-- A leitura é pela consultoria (o conferido de qualquer pessoa) e o índice cobre a FK composta.
CREATE INDEX ix_primeiros_passos_marca_consultoria ON primeiros_passos_marca (consultoria_id, usuario_id);

ALTER TABLE primeiros_passos_marca ADD CONSTRAINT fk_primeiros_passos_marca_usuario
    FOREIGN KEY (consultoria_id, usuario_id) REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
