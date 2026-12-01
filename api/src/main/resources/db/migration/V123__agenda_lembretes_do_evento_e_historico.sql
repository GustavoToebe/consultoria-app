-- Agenda: lembretes do evento pessoal e histórico do compromisso (docs/planos/agenda-lista-e-editor-unificado-30-11.md, A3 e A4).
-- Número PROVISÓRIO: renumerar no merge para o próximo livre (a V199 é da frente execucao-e-fim-do-treino-30-11).

-- 1. Lembretes do evento (A3): o mesmo formato e o mesmo CHECK do compromisso (V084), mas o evento antigo fica sem lembrete ('{}').
-- O lembrete vale para a série inteira (não há lembrete por exceção). Duplicata é recusada pelo serviço, como no compromisso.
ALTER TABLE evento_agenda ADD COLUMN lembretes_minutos integer[] NOT NULL DEFAULT '{}';
ALTER TABLE evento_agenda ADD CONSTRAINT ck_evento_agenda_lembretes CHECK (
    cardinality(lembretes_minutos) <= 5
    AND array_position(lembretes_minutos, NULL::integer) IS NULL
    AND 1 <= ALL (lembretes_minutos)
    AND 40320 >= ALL (lembretes_minutos));

-- 2. Histórico do compromisso (A4): uma linha por fato, só tipo fixo, quem fez e quando. Nunca observação, local nem texto livre.
-- Sem retroativo: compromisso anterior a esta migration começa sem histórico.
--  - usuario_id: quem fez; nulo se o membro saiu (SET NULL só da coluna) ou se foi o sistema.
--  - aluno_id: só em REALIZADO e FALTOU (de quem foi a presença). Sai com o aluno: ON DELETE CASCADE na exclusão e, na
--    anonimização, o AgendaService.apagarDoAluno apaga as linhas dele (o aluno anonimizado continua existindo).
--  - de_inicio: só em REMARCADO, o início anterior.
--  - ordem: desempata linhas do mesmo instante (gerada pelo banco, só leitura para o app).
CREATE TABLE compromisso_historico (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL REFERENCES consultoria (id),
    compromisso_id  uuid NOT NULL,
    tipo            varchar(12) NOT NULL
        CONSTRAINT ck_compromisso_historico_tipo CHECK (tipo IN ('CRIADO', 'REMARCADO', 'REALIZADO', 'FALTOU', 'CANCELADO', 'REATIVADO')),
    usuario_id      uuid,
    aluno_id        uuid,
    de_inicio       timestamptz,
    em              timestamptz NOT NULL DEFAULT now(),
    ordem           bigint GENERATED ALWAYS AS IDENTITY,
    CONSTRAINT ck_compromisso_historico_aluno CHECK (aluno_id IS NULL OR tipo IN ('REALIZADO', 'FALTOU')),
    CONSTRAINT ck_compromisso_historico_de_inicio CHECK ((tipo = 'REMARCADO') = (de_inicio IS NOT NULL)),
    CONSTRAINT fk_compromisso_historico_compromisso FOREIGN KEY (consultoria_id, compromisso_id)
        REFERENCES compromisso (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_compromisso_historico_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (usuario_id),
    CONSTRAINT fk_compromisso_historico_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE
);
-- A leitura de um compromisso (do mais antigo ao mais novo) e o CASCADE de apagá-lo.
CREATE INDEX ix_compromisso_historico_compromisso ON compromisso_historico (consultoria_id, compromisso_id, em);
-- Lado da FK do aluno: a exclusão do aluno e o apagar da anonimização.
CREATE INDEX ix_compromisso_historico_aluno ON compromisso_historico (consultoria_id, aluno_id) WHERE aluno_id IS NOT NULL;
