-- Assistente Operacional de IA (docs/planos/assistente-operacional-ia.md, passos 1 a 3). Número PROVISÓRIO (a coordenadora renumera no
-- merge com a main). Só aditiva, para subir sem queda: tabelas novas sem FK no CREATE, índices antes e, no fim, uma instrução ALTER por
-- tabela com as FKs (a mesma forma da V165).
-- Privacidade (LGPD): `agente_mensagem.texto`, `agente_alteracao.snapshot_antes`/`.descricoes` e `agente_preferencia.texto` podem ter
-- dado de saúde ou do trabalho do treinador: nunca vão a log nem à auditoria; a retenção de 90 dias (AgenteRetencao) e a anonimização
-- do aluno apagam as conversas e as alterações. Nenhuma coluna guarda segredo; a chave do provedor fica só no ambiente.

-- 1. Créditos: uma linha por consultoria (criada na primeira mensagem). `usados_no_ciclo` conta o mês corrente (Brasília); a
--    franquia mensal NÃO é gravada aqui (vem da configuração hoje e, no passo 5, dos direitos da Central). `saldo_avulso` não expira.
CREATE TABLE agente_saldo (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    ciclo_inicio    date NOT NULL,
    ciclo_fim       date NOT NULL,
    usados_no_ciclo bigint NOT NULL DEFAULT 0,
    saldo_avulso    bigint NOT NULL DEFAULT 0,
    versao          bigint NOT NULL DEFAULT 0,
    atualizado_em   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_agente_saldo_consultoria UNIQUE (consultoria_id),
    CONSTRAINT ck_agente_saldo_valores CHECK (usados_no_ciclo >= 0 AND saldo_avulso >= 0 AND ciclo_fim >= ciclo_inicio)
);

-- 2. Identidade do agente: uma linha por consultoria, criada só quando o administrador muda algo (sem linha = padrões de fábrica).
CREATE TABLE agente_configuracao (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    nome           varchar(30) NOT NULL DEFAULT 'Over',
    estilo_avatar  varchar(24) NOT NULL DEFAULT 'ORBE',
    tom            varchar(12) NOT NULL DEFAULT 'DIRETO',
    avatar_tipo    varchar(10),
    avatar_bytes   bytea,
    versao         bigint NOT NULL DEFAULT 0,
    atualizado_em  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_agente_configuracao_consultoria UNIQUE (consultoria_id),
    CONSTRAINT ck_agente_configuracao_nome CHECK (char_length(btrim(nome)) BETWEEN 1 AND 30),
    CONSTRAINT ck_agente_configuracao_estilo CHECK (estilo_avatar IN ('ORBE', 'PRISMA', 'PULSO', 'ESCUDO', 'LOGO_CONSULTORIA', 'AVATAR_PROPRIO')),
    CONSTRAINT ck_agente_configuracao_tom CHECK (tom IN ('DIRETO', 'DETALHISTA', 'PARCEIRO')),
    CONSTRAINT ck_agente_configuracao_avatar CHECK ((avatar_bytes IS NULL) = (avatar_tipo IS NULL)
        AND (avatar_bytes IS NULL OR octet_length(avatar_bytes) <= 262144))
);

-- 3. Memórias e preferências da consultoria (sem dado pessoal de aluno): teto de 50 ativas conferido no serviço.
CREATE TABLE agente_preferencia (
    id                uuid PRIMARY KEY,
    consultoria_id    uuid NOT NULL,
    categoria         varchar(10) NOT NULL,
    texto             varchar(240) NOT NULL,
    texto_normalizado varchar(240) NOT NULL,
    criado_por        uuid,
    criado_em         timestamptz NOT NULL DEFAULT now(),
    versao            bigint NOT NULL DEFAULT 0,
    CONSTRAINT ck_agente_preferencia_categoria CHECK (categoria IN ('TREINO', 'DIETA', 'APELIDO', 'ESTILO')),
    CONSTRAINT ck_agente_preferencia_texto CHECK (char_length(btrim(texto)) BETWEEN 1 AND 240)
);
CREATE UNIQUE INDEX ux_agente_preferencia_texto ON agente_preferencia (consultoria_id, texto_normalizado);

-- 4. Conversa (do usuário que a abriu: ninguém mais da equipe a lê) e mensagens. `creditos_consumidos` fica na resposta do agente.
CREATE TABLE agente_conversa (
    id                uuid PRIMARY KEY,
    consultoria_id    uuid NOT NULL,
    usuario_id        uuid NOT NULL,
    aluno_contexto_id uuid,
    criado_em         timestamptz NOT NULL DEFAULT now(),
    atualizado_em     timestamptz NOT NULL DEFAULT now(),
    versao            bigint NOT NULL DEFAULT 0,
    CONSTRAINT ux_agente_conversa_consultoria_id UNIQUE (consultoria_id, id)
);
CREATE INDEX ix_agente_conversa_usuario ON agente_conversa (consultoria_id, usuario_id, atualizado_em DESC);
CREATE INDEX ix_agente_conversa_aluno ON agente_conversa (consultoria_id, aluno_contexto_id) WHERE aluno_contexto_id IS NOT NULL;
CREATE INDEX ix_agente_conversa_atualizado ON agente_conversa (atualizado_em);

CREATE TABLE agente_mensagem (
    id                  uuid PRIMARY KEY,
    consultoria_id      uuid NOT NULL,
    conversa_id         uuid NOT NULL,
    papel               varchar(10) NOT NULL,
    texto               text NOT NULL DEFAULT '',
    creditos_consumidos integer NOT NULL DEFAULT 0,
    criado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_agente_mensagem_papel CHECK (papel IN ('USUARIO', 'ASSISTENTE')),
    CONSTRAINT ck_agente_mensagem_texto CHECK (char_length(texto) <= 8000),
    CONSTRAINT ck_agente_mensagem_creditos CHECK (creditos_consumidos >= 0),
    CONSTRAINT ux_agente_mensagem_consultoria_id UNIQUE (consultoria_id, id)
);
CREATE INDEX ix_agente_mensagem_conversa ON agente_mensagem (consultoria_id, conversa_id, criado_em);

-- 5. Alteração em rascunho feita pelo agente numa mensagem (um plano por linha): o rascunho de antes, para o Desfazer, e a versão
--    do plano logo depois (o Desfazer só vale se ninguém mexeu depois: 409 CONFLITO_EDICAO). Sem FK para o plano (treino e dieta são
--    tabelas diferentes); o serviço confere o plano e o aluno na hora de desfazer.
CREATE TABLE agente_alteracao (
    id            uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    mensagem_id   uuid NOT NULL,
    tipo          varchar(10) NOT NULL,
    plano_id      uuid NOT NULL,
    aluno_id      uuid NOT NULL,
    titulo_antes  varchar(120) NOT NULL,
    inicio_antes  date,
    fim_antes     date,
    snapshot_antes jsonb NOT NULL,
    versao_depois bigint NOT NULL,
    descricoes    jsonb NOT NULL DEFAULT '[]',
    campos        jsonb NOT NULL DEFAULT '[]',
    desfeito_em   timestamptz,
    criado_em     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_agente_alteracao_tipo CHECK (tipo IN ('TREINO', 'DIETA')),
    CONSTRAINT ux_agente_alteracao_mensagem_plano UNIQUE (mensagem_id, plano_id)
);
CREATE INDEX ix_agente_alteracao_aluno ON agente_alteracao (consultoria_id, aluno_id);

ALTER TABLE agente_saldo
    ADD CONSTRAINT fk_agente_saldo_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);

ALTER TABLE agente_configuracao
    ADD CONSTRAINT fk_agente_configuracao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);

ALTER TABLE agente_preferencia
    ADD CONSTRAINT fk_agente_preferencia_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_agente_preferencia_autor FOREIGN KEY (consultoria_id, criado_por) REFERENCES usuario (consultoria_id, id)
        ON DELETE SET NULL (criado_por);

ALTER TABLE agente_conversa
    ADD CONSTRAINT fk_agente_conversa_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_agente_conversa_usuario FOREIGN KEY (consultoria_id, usuario_id) REFERENCES usuario (consultoria_id, id)
        ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_conversa_aluno FOREIGN KEY (consultoria_id, aluno_contexto_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE SET NULL (aluno_contexto_id);

ALTER TABLE agente_mensagem
    ADD CONSTRAINT fk_agente_mensagem_conversa FOREIGN KEY (consultoria_id, conversa_id) REFERENCES agente_conversa (consultoria_id, id)
        ON DELETE CASCADE;

ALTER TABLE agente_alteracao
    ADD CONSTRAINT fk_agente_alteracao_mensagem FOREIGN KEY (consultoria_id, mensagem_id) REFERENCES agente_mensagem (consultoria_id, id)
        ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_alteracao_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id)
        ON DELETE CASCADE;
