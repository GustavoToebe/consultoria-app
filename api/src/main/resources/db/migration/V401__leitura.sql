-- Leitura única (docs/planos/leitura-com-ia-e-dicionario-22-12.md, L2). Número PROVISÓRIO: renumerar no merge com a main.
-- A entrada (arquivo ou texto) não é gravada. `resultado` é a proposta (dado de dieta ou de saúde): sai ao ser usada ou em
-- 24 h, com o aluno (cascade) e na anonimização. Não entra na exportação por ser temporária. Nunca em log.
CREATE TABLE leitura (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    usuario_id     uuid         NOT NULL,
    aluno_id       uuid,
    alvo           varchar(12)  NOT NULL,
    estado         varchar(12)  NOT NULL,
    etapa          varchar(12)  NOT NULL,
    resultado      jsonb,
    erro_codigo    varchar(64),
    erro_mensagem  varchar(300),
    criada_em      timestamptz  NOT NULL,
    expira_em      timestamptz  NOT NULL,
    CONSTRAINT ck_leitura_alvo CHECK (alvo IN ('TREINO', 'DIETA', 'MOBILIDADE', 'EXAME')),
    CONSTRAINT ck_leitura_estado CHECK (estado IN ('NA_FILA', 'LENDO', 'PRONTA', 'FALHOU'))
);
CREATE INDEX ix_leitura_usuario ON leitura (consultoria_id, usuario_id, criada_em);
CREATE INDEX ix_leitura_aluno ON leitura (consultoria_id, aluno_id);

ALTER TABLE leitura ADD CONSTRAINT fk_leitura_usuario FOREIGN KEY (consultoria_id, usuario_id)
    REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE leitura ADD CONSTRAINT fk_leitura_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
