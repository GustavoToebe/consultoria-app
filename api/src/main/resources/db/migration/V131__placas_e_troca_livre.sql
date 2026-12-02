-- Máquinas de placas e troca por qualquer exercício (01/12, plano docs/planos/placas-no-aluno.md).
-- 1) A série do aluno guarda, além da carga em kg (sempre = placas × peso da placa), quantas placas foram e quanto pesava cada
--    uma NAQUELE registro: mudar o peso depois não reescreve o passado. As duas colunas vêm juntas ou nenhuma; o produto cabe
--    nos 2000 kg do teto da carga (50 × 50 daria 2500). Tabela com linhas: CHECK NOT VALID (nada antigo tem placas).
-- 2) A escolha "kg ⇄ placas" e o peso da placa ficam por aluno e exercício (vale em todos os aparelhos; o treinador vê e
--    ajusta o peso). Peso nulo = o aluno nunca informou (o app conta 5 kg e avisa).
-- 3) Opção da consultoria: o aluno pode trocar o exercício do dia por qualquer um da biblioteca (padrão ligada). Desligada,
--    fica só a troca pelas alternativas do plano.
ALTER TABLE execucao_serie ADD COLUMN placas smallint;
ALTER TABLE execucao_serie ADD COLUMN peso_da_placa_kg numeric(5,2);
ALTER TABLE execucao_serie ADD CONSTRAINT ck_execucao_serie_placas CHECK (
    (placas IS NULL AND peso_da_placa_kg IS NULL)
    OR (placas BETWEEN 1 AND 50 AND peso_da_placa_kg BETWEEN 0.5 AND 50 AND placas * peso_da_placa_kg <= 2000)) NOT VALID;

CREATE TABLE placas_do_exercicio (
    consultoria_id   uuid        NOT NULL,
    aluno_id         uuid        NOT NULL,
    exercicio_id     uuid        NOT NULL,
    em_placas        boolean     NOT NULL DEFAULT false,
    peso_da_placa_kg numeric(5,2),
    -- Quando a pessoa fez a mudança (relógio do aparelho): o mais novo vence, como nos registros de série.
    alterado_em      timestamptz NOT NULL,
    CONSTRAINT pk_placas_do_exercicio PRIMARY KEY (consultoria_id, aluno_id, exercicio_id),
    CONSTRAINT fk_placas_do_exercicio_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_placas_do_exercicio_exercicio FOREIGN KEY (consultoria_id, exercicio_id)
        REFERENCES exercicio (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT ck_placas_do_exercicio_peso CHECK (peso_da_placa_kg IS NULL OR peso_da_placa_kg BETWEEN 0.5 AND 50)
);
-- A FK composta para exercicio precisa de índice próprio (a PK tem o aluno no meio): apagar exercício não varre a tabela.
CREATE INDEX ix_placas_do_exercicio_exercicio ON placas_do_exercicio (consultoria_id, exercicio_id);

ALTER TABLE consultoria ADD COLUMN aluno_troca_livre boolean NOT NULL DEFAULT true;
