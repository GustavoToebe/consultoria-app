-- Pesquisa de satisfação (NPS), 07/12 (docs/planos/pesquisa-de-satisfacao-nps.md). V142 (a V141 é a da inadimplência). Desligada por padrão em cada consultoria; o controle é do
-- Administrador (SATISFACAO_ALTERAR). Sem compatibilidade: ainda não há cliente real.
-- motivo e relato_problema são texto livre do aluno (dado sensível): nunca em log, auditoria nem mensagem de erro.

-- 1. Configuração, uma por consultoria, criada na primeira gravação (sem linha = desligada, as 5 áreas ligadas). As áreas são
--    fixas (códigos do enum AreaDeSatisfacao); o treinador só desliga algumas, e o CHECK impede código inventado.
CREATE TABLE satisfacao_configuracao (
    id               uuid PRIMARY KEY,
    consultoria_id   uuid NOT NULL REFERENCES consultoria (id),
    ligada           boolean NOT NULL DEFAULT false,
    areas_desligadas text[] NOT NULL DEFAULT '{}'
        CONSTRAINT ck_satisfacao_areas CHECK (areas_desligadas <@ ARRAY['MONTAGEM_TREINOS', 'DIETA', 'ATENDIMENTO', 'PRAZO_ATUALIZACOES', 'APLICATIVO']::text[]),
    versao           bigint NOT NULL DEFAULT 0,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    atualizado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_satisfacao_configuracao_consultoria UNIQUE (consultoria_id)
);

-- 2. O convite: um por aluno por "Pedir avaliação". Expira em 14 dias (expira_em, calculada na leitura: sem rotina); "Agora não"
--    grava adiado_ate (esconde o cartão por 3 dias). A taxa de resposta é respondidas ÷ convites do período.
CREATE TABLE satisfacao_convite (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria (id),
    aluno_id       uuid NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    expira_em      timestamptz NOT NULL,
    adiado_ate     timestamptz,
    respondido_em  timestamptz,
    CONSTRAINT ux_satisfacao_convite_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT fk_satisfacao_convite_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE
);
CREATE INDEX ix_satisfacao_convite_periodo ON satisfacao_convite (consultoria_id, criado_em);
CREATE INDEX ix_satisfacao_convite_aluno ON satisfacao_convite (consultoria_id, aluno_id, criado_em DESC);

-- 3. A resposta (uma por convite). Imutável depois de enviada; só a anonimização limpa o texto. `atencao` congela se a regra
--    "Avaliação baixa" valia para o aluno no envio (nota 0 a 6 ou teve problema).
CREATE TABLE satisfacao_resposta (
    id               uuid PRIMARY KEY,
    consultoria_id   uuid NOT NULL REFERENCES consultoria (id),
    aluno_id         uuid NOT NULL,
    convite_id       uuid NOT NULL,
    nota_geral       integer NOT NULL CONSTRAINT ck_satisfacao_nota CHECK (nota_geral BETWEEN 0 AND 10),
    motivo           varchar(1000),
    autoriza_contato boolean NOT NULL,
    teve_problema    boolean NOT NULL,
    relato_problema  varchar(1000),
    atencao          boolean NOT NULL DEFAULT false,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_satisfacao_resposta_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ux_satisfacao_resposta_convite UNIQUE (consultoria_id, convite_id),
    CONSTRAINT ck_satisfacao_relato CHECK (teve_problema OR relato_problema IS NULL),
    CONSTRAINT fk_satisfacao_resposta_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_satisfacao_resposta_convite FOREIGN KEY (consultoria_id, convite_id)
        REFERENCES satisfacao_convite (consultoria_id, id) ON DELETE CASCADE
);
CREATE INDEX ix_satisfacao_resposta_periodo ON satisfacao_resposta (consultoria_id, criado_em DESC);

-- 4. A nota de cada área na resposta, com o código e o nome congelados no envio. N/A = nao_se_aplica e nota nula.
CREATE TABLE satisfacao_resposta_area (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria (id),
    resposta_id    uuid NOT NULL,
    area_codigo    varchar(30) NOT NULL,
    area_nome      varchar(60) NOT NULL,
    ordem          integer NOT NULL,
    nao_se_aplica  boolean NOT NULL,
    nota           integer,
    CONSTRAINT ck_satisfacao_area_nota CHECK ((nao_se_aplica AND nota IS NULL) OR (NOT nao_se_aplica AND nota BETWEEN 0 AND 10)),
    CONSTRAINT ux_satisfacao_resposta_area UNIQUE (consultoria_id, resposta_id, area_codigo),
    CONSTRAINT fk_satisfacao_area_resposta FOREIGN KEY (consultoria_id, resposta_id)
        REFERENCES satisfacao_resposta (consultoria_id, id) ON DELETE CASCADE
);

-- 5. A regra de atenção "Avaliação baixa" (NOTA_BAIXA, 10 caracteres; a coluna é varchar(24) desde a V141): sem pergunta e sem número,
--    como a NOTA_NO_TREINO (por isso fica fora do ck_regra_atencao_limite da V141, que só pede número nos tipos que o têm). O CHECK do fato da atualização (atualizacao_atencao.tipo) não muda: a regra não vem de atualização.
ALTER TABLE regra_de_atencao DROP CONSTRAINT ck_regra_atencao_tipo;
ALTER TABLE regra_de_atencao ADD CONSTRAINT ck_regra_atencao_tipo
    CHECK (tipo IN ('NOTA_ABAIXO', 'NOTA_CAIU', 'SIM', 'PESO_MUDOU', 'POUCOS_TREINOS', 'ITEM_MARCADO', 'NOTA_NO_TREINO', 'PAGAMENTO_ATRASADO', 'NOTA_BAIXA')) NOT VALID;
ALTER TABLE regra_de_atencao VALIDATE CONSTRAINT ck_regra_atencao_tipo;
