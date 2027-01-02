-- Cuidados de saúde (docs/planos/cuidados-de-saude.md): o treinador publicou mantendo um exercício ou movimento com alerta, e a
-- orientação da consultoria passa a ligar exercícios. É dado de saúde (LGPD): ids e o nome do item, nada do aluno. Sai junto com
-- o cuidado (cascade), que sai com o aluno. Só aditiva: tabela nova (com a FK depois) e duas colunas nulas.
CREATE TABLE cuidado_mantido (
    id              uuid         PRIMARY KEY,
    consultoria_id  uuid         NOT NULL,
    cuidado_id      uuid         NOT NULL,
    -- Revisão do cuidado na hora: se ele mudar, a publicação volta a perguntar.
    cuidado_revisao integer      NOT NULL,
    plano_id        uuid         NOT NULL,
    -- Exercício da biblioteca ou, na mobilidade, o id derivado do nome do movimento: sem FK.
    item_id         uuid         NOT NULL,
    item_nome       varchar(160) NOT NULL,
    autor_id        uuid         NOT NULL,
    criado_em       timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_cuidado_mantido ON cuidado_mantido (consultoria_id, cuidado_id, cuidado_revisao, plano_id, item_id);
ALTER TABLE cuidado_mantido ADD CONSTRAINT fk_cuidado_mantido_cuidado
    FOREIGN KEY (consultoria_id, cuidado_id) REFERENCES cuidado_saude (consultoria_id, id) ON DELETE CASCADE;
-- Ids de exercícios separados por vírgula (até 20 em cada).
ALTER TABLE cuidado_orientacao ADD COLUMN evitar_exercicios varchar(800);
ALTER TABLE cuidado_orientacao ADD COLUMN preferir_exercicios varchar(800);
