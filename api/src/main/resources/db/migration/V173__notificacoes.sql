-- Central de notificações, passo N1 (docs/planos/central-de-notificacoes-21-12.md). NÚMERO PROVISÓRIO (última na origin/main = V165, +25):
-- a coordenadora renumera no merge. Só aditiva (blue-green): tabela nova, índices nela e a FK em ALTER no fim.
-- Uma linha por aviso do sino de um usuário (treinador ou aluno), só dele. O texto é o mesmo fixo e genérico do push (sem nome, valor
-- nem dado de saúde); `destino` é uma rota interna do app (nunca URL externa). `chave` é a origem do aviso: o reenvio do mesmo evento
-- não duplica (UNIQUE usuário + tipo + chave). Itens lidos há mais de 90 dias saem numa rotina diária; as linhas somem com o usuário.
-- Sem GRANT: o ALTER DEFAULT PRIVILEGES de api/scripts/roles-banco.sql já dá DML ao papel do app (docs/papeis-banco.md).
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE notificacao;
--   DELETE FROM flyway_schema_history WHERE version = '190';
CREATE TABLE notificacao (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    usuario_id     uuid         NOT NULL,
    tipo           varchar(40)  NOT NULL,
    titulo         varchar(120) NOT NULL,
    texto          varchar(280) NOT NULL,
    destino        varchar(200),
    chave          varchar(120) NOT NULL,
    criada_em      timestamptz  NOT NULL DEFAULT now(),
    lida_em        timestamptz,
    CONSTRAINT uq_notificacao_origem UNIQUE (usuario_id, tipo, chave),
    CONSTRAINT ck_notificacao_destino CHECK (destino IS NULL
        OR destino ~ '^/([A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*)?(\?[A-Za-z0-9_=&.-]*)?$')
);

-- A lista do sino (mais novas primeiro), a contagem de não lidas e a limpeza dos lidos antigos.
CREATE INDEX ix_notificacao_usuario ON notificacao (usuario_id, criada_em DESC);
CREATE INDEX ix_notificacao_nao_lidas ON notificacao (usuario_id) WHERE lida_em IS NULL;
CREATE INDEX ix_notificacao_lidas_em ON notificacao (lida_em) WHERE lida_em IS NOT NULL;

ALTER TABLE notificacao
    ADD CONSTRAINT fk_notificacao_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
