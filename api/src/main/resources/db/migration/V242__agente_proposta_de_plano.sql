-- Over, reforma de segurança, PR3 (docs/planos/seguranca-over.md). Número PROVISÓRIO: renumerar no merge. Só aditiva: tabela nova,
-- índice e, no fim, as FKs. A proposta é a prévia que o Over montou e a pessoa confirma ou recusa na tela; o conteúdo pode ter dieta
-- (dado sensível): nunca vai a log nem à auditoria. Sai em cascata com a mensagem (retenção de 90 dias e anonimização do aluno).
CREATE TABLE agente_proposta_de_plano (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    conversa_id     uuid NOT NULL,
    mensagem_id     uuid NOT NULL,
    usuario_id      uuid NOT NULL,
    aluno_id        uuid NOT NULL,
    tipo            varchar(6) NOT NULL,
    plano_id        uuid NOT NULL,
    versao_base     bigint NOT NULL,
    conteudo_depois jsonb NOT NULL,
    diferencas      jsonb NOT NULL,
    situacao        varchar(8) NOT NULL DEFAULT 'ABERTA',
    expira_em       timestamptz NOT NULL,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    decidida_em     timestamptz,
    CONSTRAINT ux_agente_proposta_de_plano_mensagem UNIQUE (consultoria_id, mensagem_id),
    CONSTRAINT ck_agente_proposta_de_plano_tipo CHECK (tipo IN ('TREINO', 'DIETA')),
    CONSTRAINT ck_agente_proposta_de_plano_situacao CHECK (situacao IN ('ABERTA', 'APLICADA', 'RECUSADA'))
);
CREATE INDEX ix_agente_proposta_de_plano_aluno ON agente_proposta_de_plano (consultoria_id, aluno_id);

ALTER TABLE agente_proposta_de_plano
    ADD CONSTRAINT fk_agente_proposta_de_plano_mensagem FOREIGN KEY (consultoria_id, mensagem_id)
        REFERENCES agente_mensagem (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_proposta_de_plano_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
