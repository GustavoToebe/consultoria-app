-- Central de notificações, passo N2 (docs/planos/central-de-notificacoes-21-12.md; contrato da Central v1, seção 6.10). NÚMERO
-- PROVISÓRIO (V190 + 1): a coordenadora renumera no merge. Só aditiva (blue-green): tabelas novas, índice nelas e as FKs em ALTER no fim.
-- `comunicado` é GLOBAL (igual para todas as consultorias; sem consultoria_id): a API busca o retrato na Central a cada poucos
-- minutos e faz upsert pelo `id` da Central. `encerrado_em` marca o que sumiu do retrato (arquivado ou expirado lá); volta a nulo se
-- reaparecer. O corpo é Markdown sem HTML e só https (revalidado na API antes de gravar). `comunicado_leitura` guarda quem já leu,
-- por usuário (o aparelho de outro usuário não vê), e sai com o usuário ou com o comunicado (retenção de 90 dias após encerrar).
-- Sem GRANT: o ALTER DEFAULT PRIVILEGES de api/scripts/roles-banco.sql já dá DML ao papel do app (docs/papeis-banco.md).
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE comunicado_leitura;
--   DROP TABLE comunicado;
--   DELETE FROM flyway_schema_history WHERE version = '191';
CREATE TABLE comunicado (
    id            uuid          PRIMARY KEY,
    titulo        varchar(120)  NOT NULL,
    resumo        varchar(280)  NOT NULL,
    corpo         varchar(8000) NOT NULL,
    publico       varchar(10)   NOT NULL,
    urgente       boolean       NOT NULL DEFAULT false,
    publicar_em   timestamptz   NOT NULL,
    expira_em     timestamptz,
    destino       varchar(200),
    encerrado_em  timestamptz,
    atualizado_em timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ck_comunicado_publico CHECK (publico IN ('TREINADOR', 'ALUNO', 'TODOS')),
    CONSTRAINT ck_comunicado_destino CHECK (destino IS NULL
        OR destino ~ '^/([A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*)?(\?[A-Za-z0-9_=&.-]*)?$')
);

CREATE INDEX ix_comunicado_vivos ON comunicado (publicar_em DESC) WHERE encerrado_em IS NULL;

CREATE TABLE comunicado_leitura (
    usuario_id     uuid        NOT NULL,
    comunicado_id  uuid        NOT NULL,
    consultoria_id uuid        NOT NULL,
    lida_em        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_comunicado_leitura PRIMARY KEY (usuario_id, comunicado_id)
);

CREATE INDEX ix_comunicado_leitura_comunicado ON comunicado_leitura (comunicado_id);

-- Uma só instrução por tabela: a segunda FK já pegaria a trava da primeira.
ALTER TABLE comunicado_leitura
    ADD CONSTRAINT fk_comunicado_leitura_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_comunicado_leitura_comunicado FOREIGN KEY (comunicado_id)
        REFERENCES comunicado (id) ON DELETE CASCADE;
