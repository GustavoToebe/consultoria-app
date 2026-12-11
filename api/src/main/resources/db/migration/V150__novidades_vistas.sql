-- Novidades do painel: o conteúdo de cada novidade mora em arquivos .md do app e nunca vem para o banco. Aqui fica só o
-- estado de cada usuário do painel (TREINADOR), igual em todos os aparelhos: quais novidades ele já viu e até quando
-- adiou a janela ("Ver amanhã"). Sem texto livre nem dado pessoal; as linhas somem com o usuário (cascade).
-- Sem GRANT: o ALTER DEFAULT PRIVILEGES de api/scripts/roles-banco.sql já dá DML ao papel do app (docs/papeis-banco.md).
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE novidade_vista;
--   ALTER TABLE usuario DROP COLUMN novidades_adiadas_ate;
--   DELETE FROM flyway_schema_history WHERE version = '150';

-- shortcut: uma linha por novidade vista e por usuário, sem limpeza; se o volume pesar, apagar as de novidades retiradas do app.
CREATE TABLE novidade_vista (
    consultoria_id uuid        NOT NULL REFERENCES consultoria (id),
    usuario_id     uuid        NOT NULL,
    novidade_id    varchar(80) NOT NULL,
    vista_em       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_novidade_vista PRIMARY KEY (usuario_id, novidade_id),
    CONSTRAINT fk_novidade_vista_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT ck_novidade_vista_id CHECK (novidade_id ~ '^[a-z0-9][a-z0-9-]{2,79}$')
);

-- "Ver amanhã": a janela fica adiada enquanto a data de hoje (Brasília) for menor que esta. Nula = nunca adiou.
ALTER TABLE usuario ADD COLUMN novidades_adiadas_ate date;
