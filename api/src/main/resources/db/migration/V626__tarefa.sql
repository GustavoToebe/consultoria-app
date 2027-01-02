-- Tarefas do treinador (app de computador): cada membro da equipe vê e altera só as próprias. "pedido_id" torna a criação
-- idempotente; "gerada_de_id" marca a próxima de uma tarefa que se repete (uma só por origem; sem FK, a origem pode já ter
-- saído pela retenção). Título e observação são texto livre que pode citar aluno: nunca em log nem na auditoria. Só tabela nova.
CREATE TABLE tarefa (
    id             uuid PRIMARY KEY,
    consultoria_id uuid          NOT NULL,
    dono_id        uuid          NOT NULL,
    pedido_id      uuid          NOT NULL,
    titulo         varchar(200)  NOT NULL CHECK (length(btrim(titulo)) > 0),
    observacao     varchar(2000),
    data           date,
    hora           time,
    repeticao      text          NOT NULL DEFAULT 'NUNCA' CHECK (repeticao IN ('NUNCA', 'DIARIA', 'SEMANAL', 'MENSAL')),
    dias_semana    smallint      CHECK (dias_semana BETWEEN 1 AND 127),
    aluno_id       uuid,
    inscricao_id   uuid,
    gerada_de_id   uuid,
    concluida_em   timestamptz,
    criada_em      timestamptz   NOT NULL DEFAULT now(),
    versao         bigint        NOT NULL DEFAULT 0,
    CONSTRAINT uq_tarefa_pedido UNIQUE (consultoria_id, dono_id, pedido_id),
    CONSTRAINT ck_tarefa_hora_com_data CHECK (hora IS NULL OR data IS NOT NULL),
    CONSTRAINT ck_tarefa_repeticao_com_data CHECK (repeticao = 'NUNCA' OR data IS NOT NULL),
    CONSTRAINT ck_tarefa_dias_so_semanal CHECK ((repeticao = 'SEMANAL') = (dias_semana IS NOT NULL)),
    CONSTRAINT ck_tarefa_uma_pessoa CHECK (aluno_id IS NULL OR inscricao_id IS NULL)
);
CREATE UNIQUE INDEX uq_tarefa_gerada_de ON tarefa (consultoria_id, gerada_de_id) WHERE gerada_de_id IS NOT NULL;
CREATE INDEX ix_tarefa_aluno ON tarefa (consultoria_id, aluno_id) WHERE aluno_id IS NOT NULL;
CREATE INDEX ix_tarefa_inscricao ON tarefa (consultoria_id, inscricao_id) WHERE inscricao_id IS NOT NULL;

-- Um ALTER só: depois da primeira FK a tabela que existe já está travada, e o deploy sem queda recusaria outro comando.
ALTER TABLE tarefa
    ADD CONSTRAINT fk_tarefa_dono FOREIGN KEY (consultoria_id, dono_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_tarefa_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_tarefa_inscricao FOREIGN KEY (consultoria_id, inscricao_id)
        REFERENCES inscricao (consultoria_id, id) ON DELETE CASCADE;
