-- Ciclo menstrual, entrega E2 (docs/planos/ciclo-refeito.md): o momento informado pela aluna, com histórico, e o que o treinador vê.
-- Dado de saúde (LGPD): nunca em log, auditoria ou mensagem de erro. O fim de um momento é o início do seguinte: não há coluna.
CREATE TABLE ciclo_momento (
    id             uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    tipo           varchar(30) NOT NULL,
    inicio         date        NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    alterado_em    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_ciclo_momento_aluno_inicio UNIQUE (aluno_id, inicio),
    CONSTRAINT ck_ciclo_momento_tipo CHECK (tipo IN ('CICLO_NATURAL', 'ANTICONCEPCIONAL_HORMONAL', 'GESTANTE', 'POS_PARTO',
        'MENOPAUSA', 'SEM_MENSTRUAR', 'PREFIRO_NAO_DIZER'))
);

ALTER TABLE ciclo_momento ADD CONSTRAINT fk_ciclo_momento_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
