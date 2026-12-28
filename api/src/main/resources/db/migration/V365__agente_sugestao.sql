-- Over, A3 "O que o Over percebeu". Número PROVISÓRIO. Só aditiva: tabela nova e, no fim, a FK. A chave (o texto sem acento) é única
-- por consultoria, e a sugestão recusada fica para não voltar. Sem FK para a fonte: apagá-la não pode levar a recusa junto. O texto
-- nunca leva nome, contato nem dado de aluno.
CREATE TABLE agente_sugestao (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    chave          varchar(240) NOT NULL,
    secao          varchar(16) NOT NULL,
    texto          varchar(240) NOT NULL,
    motivo         varchar(200),
    origem         varchar(8) NOT NULL,
    fonte_id       uuid,
    situacao       varchar(8) NOT NULL,
    criada_em      timestamptz NOT NULL,
    decidida_em    timestamptz,
    CONSTRAINT uq_agente_sugestao_chave UNIQUE (consultoria_id, chave),
    CONSTRAINT ck_agente_sugestao_origem CHECK (origem IN ('PLANOS', 'AJUSTE', 'RECUSA', 'FONTE')),
    CONSTRAINT ck_agente_sugestao_situacao CHECK (situacao IN ('PENDENTE', 'ACEITA', 'RECUSADA'))
);

ALTER TABLE agente_sugestao
    ADD CONSTRAINT fk_agente_sugestao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE;
