-- Alérgenos na dieta (docs/planos/alergenos-na-dieta.md): o treinador publicou mantendo um alimento com alerta. Só os ids;
-- é dado de saúde (LGPD). Sai junto com o cuidado (cascade), que sai com o aluno. Só aditiva: tabela nova, com a FK no fim.
CREATE TABLE cuidado_dispensa (
    id              uuid        PRIMARY KEY,
    consultoria_id  uuid        NOT NULL,
    cuidado_id      uuid        NOT NULL,
    -- Revisão do cuidado na hora: se ele mudar, a publicação volta a perguntar.
    cuidado_revisao integer     NOT NULL,
    plano_id        uuid        NOT NULL,
    alimento_id     uuid        NOT NULL,
    autor_id        uuid        NOT NULL,
    criado_em       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_cuidado_dispensa ON cuidado_dispensa (consultoria_id, cuidado_id, cuidado_revisao, plano_id, alimento_id);
ALTER TABLE cuidado_dispensa ADD CONSTRAINT fk_cuidado_dispensa_cuidado
    FOREIGN KEY (consultoria_id, cuidado_id) REFERENCES cuidado_saude (consultoria_id, id) ON DELETE CASCADE;
