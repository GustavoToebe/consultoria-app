-- Repasse de mês fechado (docs/planos/financeiro-24-4-reajuste-e-repasse.md; número provisório). Cada linha é o que valia ANTES de
-- uma troca: o responsável de um aluno ou a porcentagem de um membro, até o mês ate_mes (dia 1) inclusive. Sem linha, vale o
-- valor de hoje; por isso não há carga inicial (antes da primeira troca vale o que estava no dia desta migration).
-- Deploy sem queda: tabela nova; as FKs ficam no fim.
CREATE TABLE repasse_anterior (
    consultoria_id uuid NOT NULL,
    ate_mes        date NOT NULL,
    aluno_id       uuid,
    responsavel_id uuid,
    membro_id      uuid,
    percentual     numeric(5, 2),
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_repasse_anterior_de_quem CHECK ((aluno_id IS NULL) <> (membro_id IS NULL)),
    -- A segunda troca no mesmo mês não grava: vale o de antes da primeira.
    CONSTRAINT ux_repasse_anterior UNIQUE NULLS NOT DISTINCT (consultoria_id, aluno_id, membro_id, ate_mes)
);

CREATE INDEX ix_repasse_anterior_membro ON repasse_anterior (consultoria_id, membro_id);
CREATE INDEX ix_repasse_anterior_responsavel ON repasse_anterior (consultoria_id, responsavel_id);

ALTER TABLE repasse_anterior
    ADD CONSTRAINT fk_repasse_anterior_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_repasse_anterior_responsavel FOREIGN KEY (consultoria_id, responsavel_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (responsavel_id),
    ADD CONSTRAINT fk_repasse_anterior_membro FOREIGN KEY (consultoria_id, membro_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
