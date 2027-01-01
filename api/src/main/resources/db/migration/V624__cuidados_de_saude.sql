-- Cuidados de saúde, entrega A1 (docs/planos/cuidados-de-saude.md).
-- Dado de saúde (LGPD): nunca em log, auditoria, URL ou mensagem de erro.
-- Tabelas novas e a cópia das lesões com a tabela travada (decisão 1): o classificador marca `quebra` de propósito, e o deploy para a
-- API anterior antes (cerca de 1 min), para nada registrado no meio se perder. lesao_aluno fica parada, sem DROP; só a anonimização
-- ainda apaga as linhas dela.
LOCK TABLE lesao_aluno IN SHARE MODE;

CREATE TABLE cuidado_saude (
    id                   uuid          PRIMARY KEY,
    consultoria_id       uuid          NOT NULL,
    aluno_id             uuid          NOT NULL,
    tipo                 varchar(30)   NOT NULL,
    -- Alérgeno da lista (a lista muda com a norma: sem CHECK).
    codigo               varchar(30),
    alimento_id          uuid,
    catalogo_alimento_id uuid,
    grupo_do_alimento    varchar(60),
    -- Cópia do nome no registro: não muda nem some quando o item da biblioteca é renomeado, inativado ou apagado.
    nome_do_alimento     varchar(160),
    o_que                varchar(500),
    regiao               varchar(12),
    regiao_texto         varchar(80),
    lado                 varchar(8),
    gravidade_informada  varchar(80),
    intensidade          integer,
    inicio               date,
    fim                  date,
    situacao             varchar(12)   NOT NULL,
    em_recuperacao       boolean       NOT NULL DEFAULT false,
    -- Nulo = "Definir nível": o padrão de alergia e intolerância é do cruzamento, depois da orientação da consultoria.
    nivel                varchar(12),
    orientacao           varchar(1000),
    anotacao_interna     varchar(1000),
    -- Observação trazida da lesão antiga: a ficha avisa até o treinador salvar o cuidado.
    anotacao_a_revisar   boolean NOT NULL DEFAULT false,
    origem               varchar(20)   NOT NULL,
    informado_por        uuid          NOT NULL,
    informado_em         timestamptz   NOT NULL DEFAULT now(),
    confirmado_por       uuid,
    confirmado_em        timestamptz,
    revisao              integer       NOT NULL DEFAULT 1,
    versao               bigint        NOT NULL DEFAULT 0,
    id_no_aparelho       uuid,
    CONSTRAINT uq_cuidado_saude_consultoria_id UNIQUE (consultoria_id, id),
    CONSTRAINT ck_cuidado_saude_nome_do_alimento CHECK (tipo <> 'ALERGIA_ALIMENTAR'
        OR (nome_do_alimento IS NOT NULL AND btrim(nome_do_alimento) <> '')),
    CONSTRAINT ck_cuidado_saude_tipo CHECK (tipo IN ('ALERGIA_ALIMENTAR', 'INTOLERANCIA', 'OUTRA_ALERGIA', 'LESAO', 'DOR',
        'CONDICAO_DE_SAUDE', 'CIRURGIA', 'MEDICAMENTO', 'GESTACAO_E_POS_PARTO', 'OUTRA_RESTRICAO')),
    CONSTRAINT ck_cuidado_saude_situacao CHECK (situacao IN ('INFORMADO', 'CONFIRMADO', 'RESOLVIDO', 'DESCARTADO')),
    CONSTRAINT ck_cuidado_saude_nivel CHECK (nivel IN ('NAO_USAR', 'COM_CUIDADO', 'SO_INFORMAR')),
    CONSTRAINT ck_cuidado_saude_regiao CHECK (regiao IN ('OMBRO', 'COTOVELO', 'PUNHO', 'CERVICAL', 'TORACICA', 'LOMBAR', 'QUADRIL',
        'JOELHO', 'TORNOZELO', 'PE', 'OUTRA')),
    CONSTRAINT ck_cuidado_saude_lado CHECK (lado IN ('DIREITO', 'ESQUERDO', 'AMBOS')),
    CONSTRAINT ck_cuidado_saude_intensidade CHECK (intensidade BETWEEN 0 AND 10)
);
CREATE INDEX ix_cuidado_saude_aluno ON cuidado_saude (consultoria_id, aluno_id);
-- Reenviar o mesmo cadastro não duplica (o id nasce no aparelho).
CREATE UNIQUE INDEX ux_cuidado_saude_pedido ON cuidado_saude (consultoria_id, aluno_id, id_no_aparelho) WHERE id_no_aparelho IS NOT NULL;
CREATE INDEX ix_cuidado_saude_alimento ON cuidado_saude (alimento_id) WHERE alimento_id IS NOT NULL;

CREATE TABLE cuidado_evento (
    id             uuid          PRIMARY KEY,
    consultoria_id uuid          NOT NULL,
    cuidado_id     uuid          NOT NULL,
    tipo           varchar(20)   NOT NULL,
    exercicio_id   uuid,
    intensidade    integer,
    texto          varchar(1000),
    autor_id       uuid          NOT NULL,
    criado_em      timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ck_cuidado_evento_tipo CHECK (tipo IN ('INFORMADO', 'EDITADO', 'CONFIRMADO', 'DESCARTADO', 'RESOLVIDO', 'DOR_RELATADA',
        'CORRECAO_PEDIDA')),
    CONSTRAINT ck_cuidado_evento_intensidade CHECK (intensidade BETWEEN 0 AND 10)
);
CREATE INDEX ix_cuidado_evento_cuidado ON cuidado_evento (consultoria_id, cuidado_id);
CREATE INDEX ix_cuidado_evento_exercicio ON cuidado_evento (exercicio_id) WHERE exercicio_id IS NOT NULL;

-- O anexo (PDF ou JPEG) usa o bucket e o prefixo dos exames, com o id da própria linha: nunca o nome original.
CREATE TABLE liberacao_medica (
    id              uuid        PRIMARY KEY,
    consultoria_id  uuid        NOT NULL,
    aluno_id        uuid        NOT NULL,
    data            date,
    validade        date,
    arquivo_tipo    varchar(10),
    arquivo_tamanho integer,
    registrado_por  uuid        NOT NULL,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    id_no_aparelho  uuid,
    CONSTRAINT ck_liberacao_medica_data_ou_anexo CHECK (data IS NOT NULL OR arquivo_tipo IS NOT NULL),
    CONSTRAINT ck_liberacao_medica_arquivo CHECK ((arquivo_tipo IS NULL) = (arquivo_tamanho IS NULL)
        AND (arquivo_tipo IS NULL OR arquivo_tipo IN ('PDF', 'JPEG')))
);
CREATE INDEX ix_liberacao_medica_aluno ON liberacao_medica (consultoria_id, aluno_id);
CREATE UNIQUE INDEX ux_liberacao_medica_pedido ON liberacao_medica (consultoria_id, aluno_id, id_no_aparelho) WHERE id_no_aparelho IS NOT NULL;

-- Cópia das lesões, com o mesmo id. A região vira a da lista só quando é exatamente o texto que o app montava
-- (dominio/folhaDeLesao); qualquer outro fica em OUTRA com o texto inteiro.
INSERT INTO cuidado_saude (id, consultoria_id, aluno_id, tipo, o_que, regiao, regiao_texto, lado, inicio, fim, situacao,
                           em_recuperacao, anotacao_interna, anotacao_a_revisar, origem, informado_por, informado_em, confirmado_por, confirmado_em)
SELECT l.id, l.consultoria_id, l.aluno_id, 'LESAO', l.descricao,
       coalesce(g.regiao, 'OUTRA'), CASE WHEN g.regiao IS NULL THEN l.regiao END, g.lado,
       l.data_inicio, l.data_fim,
       CASE l.situacao WHEN 'RECUPERADA' THEN 'RESOLVIDO' ELSE 'CONFIRMADO' END,
       l.situacao = 'EM_RECUPERACAO', l.observacao,
       coalesce(btrim(l.observacao), '') <> '' AND l.situacao <> 'RECUPERADA', 'FICHA', l.registrado_por, l.criado_em, l.registrado_por, l.criado_em
FROM lesao_aluno l
LEFT JOIN (VALUES
    ('Ombro', 'OMBRO', NULL), ('Ombro direito', 'OMBRO', 'DIREITO'), ('Ombro esquerdo', 'OMBRO', 'ESQUERDO'),
    ('Ombro (ambos os lados)', 'OMBRO', 'AMBOS'),
    ('Cotovelo', 'COTOVELO', NULL), ('Cotovelo direito', 'COTOVELO', 'DIREITO'), ('Cotovelo esquerdo', 'COTOVELO', 'ESQUERDO'),
    ('Cotovelo (ambos os lados)', 'COTOVELO', 'AMBOS'),
    ('Punho', 'PUNHO', NULL), ('Punho direito', 'PUNHO', 'DIREITO'), ('Punho esquerdo', 'PUNHO', 'ESQUERDO'),
    ('Punho (ambos os lados)', 'PUNHO', 'AMBOS'),
    ('Cervical', 'CERVICAL', NULL), ('Lombar', 'LOMBAR', NULL),
    ('Quadril', 'QUADRIL', NULL), ('Quadril direito', 'QUADRIL', 'DIREITO'), ('Quadril esquerdo', 'QUADRIL', 'ESQUERDO'),
    ('Quadril (ambos os lados)', 'QUADRIL', 'AMBOS'),
    ('Joelho', 'JOELHO', NULL), ('Joelho direito', 'JOELHO', 'DIREITO'), ('Joelho esquerdo', 'JOELHO', 'ESQUERDO'),
    ('Joelho (ambos os lados)', 'JOELHO', 'AMBOS'),
    ('Tornozelo', 'TORNOZELO', NULL), ('Tornozelo direito', 'TORNOZELO', 'DIREITO'), ('Tornozelo esquerdo', 'TORNOZELO', 'ESQUERDO'),
    ('Tornozelo (ambos os lados)', 'TORNOZELO', 'AMBOS')
) AS g(texto, regiao, lado) ON g.texto = l.regiao;

-- Conferência: mesma quantidade e nenhum id faltando (com a mesma consultoria e o mesmo aluno). Senão a migration falha e nada muda.
DO $$
BEGIN
    IF (SELECT count(*) FROM cuidado_saude) <> (SELECT count(*) FROM lesao_aluno)
        OR EXISTS (SELECT 1 FROM lesao_aluno l WHERE NOT EXISTS (SELECT 1 FROM cuidado_saude c
                   WHERE c.id = l.id AND c.consultoria_id = l.consultoria_id AND c.aluno_id = l.aluno_id)) THEN
        RAISE EXCEPTION 'A cópia das lesões para os cuidados de saúde não confere.';
    END IF;
END $$;

-- As chaves ficam no fim, depois da cópia. Todas com consultoria_id: uma linha nunca aponta para outra consultoria.
ALTER TABLE alimento ADD CONSTRAINT uq_alimento_consultoria_id UNIQUE (consultoria_id, id);
ALTER TABLE cuidado_saude
    ADD CONSTRAINT fk_cuidado_saude_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_cuidado_saude_informado_por FOREIGN KEY (consultoria_id, informado_por) REFERENCES usuario (consultoria_id, id),
    ADD CONSTRAINT fk_cuidado_saude_confirmado_por FOREIGN KEY (consultoria_id, confirmado_por) REFERENCES usuario (consultoria_id, id),
    ADD CONSTRAINT fk_cuidado_saude_alimento FOREIGN KEY (consultoria_id, alimento_id)
        REFERENCES alimento (consultoria_id, id) ON DELETE SET NULL (alimento_id);
ALTER TABLE cuidado_evento
    ADD CONSTRAINT fk_cuidado_evento_cuidado FOREIGN KEY (consultoria_id, cuidado_id)
        REFERENCES cuidado_saude (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_cuidado_evento_autor FOREIGN KEY (consultoria_id, autor_id) REFERENCES usuario (consultoria_id, id),
    ADD CONSTRAINT fk_cuidado_evento_exercicio FOREIGN KEY (consultoria_id, exercicio_id)
        REFERENCES exercicio (consultoria_id, id) ON DELETE SET NULL (exercicio_id);
ALTER TABLE liberacao_medica
    ADD CONSTRAINT fk_liberacao_medica_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_liberacao_medica_registrado_por FOREIGN KEY (consultoria_id, registrado_por) REFERENCES usuario (consultoria_id, id);
