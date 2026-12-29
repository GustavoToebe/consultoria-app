-- Ciclo E3: como ela se sentiu no dia (energia, sono, humor) e dois sintomas novos. Dado de saúde.
-- Refaz dois CHECK de tabela que já existe (decisão D5): o deploy para a API antes. Os dois novos só afrouxam os antigos,
-- então nenhuma linha gravada falha. Número provisório.
ALTER TABLE ciclo_dia
    ADD COLUMN energia varchar(10),
    ADD COLUMN sono varchar(10),
    ADD COLUMN humor varchar(15),
    ADD CONSTRAINT ck_ciclo_dia_energia CHECK (energia IS NULL OR energia IN ('BAIXA', 'MEDIA', 'ALTA')),
    ADD CONSTRAINT ck_ciclo_dia_sono CHECK (sono IS NULL OR sono IN ('RUIM', 'REGULAR', 'BOM')),
    ADD CONSTRAINT ck_ciclo_dia_humor CHECK (humor IS NULL OR humor IN ('BEM', 'ESTAVEL', 'PARA_BAIXO', 'IRRITADA', 'ANSIOSA')),
    DROP CONSTRAINT ck_ciclo_dia_sintomas,
    ADD CONSTRAINT ck_ciclo_dia_sintomas CHECK (sintomas IS NULL OR sintomas <@ ARRAY[
        'INCHACO', 'DOR_DE_CABECA', 'SENSIBILIDADE_NAS_MAMAS', 'ACNE', 'ALTERACAO_DE_HUMOR',
        'CANSACO', 'ALTERACAO_DO_SONO', 'MAIS_FOME', 'NAUSEA', 'DOR_LOMBAR', 'ONDAS_DE_CALOR', 'SUOR_NOTURNO']::text[]),
    DROP CONSTRAINT ck_ciclo_dia_preenchido,
    ADD CONSTRAINT ck_ciclo_dia_preenchido CHECK (
        fluxo IS NOT NULL OR colica IS NOT NULL OR energia IS NOT NULL OR sono IS NOT NULL OR humor IS NOT NULL
            OR (sintomas IS NOT NULL AND cardinality(sintomas) > 0)
            OR (observacao IS NOT NULL AND length(btrim(observacao)) > 0));
