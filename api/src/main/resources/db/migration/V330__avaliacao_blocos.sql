-- Avaliação física em blocos (docs/planos/videos-plano-unico-23-12.md, 4A). NÚMERO PROVISÓRIO: renumerar no merge.
-- Mais dez perímetros (vinte ao todo), unidade em que foi medido (sem conversão), origem (medido pelo profissional ou
-- informado pelo aluno, guardados em linhas separadas) e responsável. Refaz constraints de tabela que existe: sai `quebra`.
-- A regra "ao menos uma medida" passa a ser só do serviço (uma coleta pode pedir apenas fotos).
ALTER TABLE avaliacao_fisica
    ADD COLUMN pescoco_cm                  numeric(4, 1),
    ADD COLUMN ombro_cm                    numeric(4, 1),
    ADD COLUMN braco_direito_contraido_cm  numeric(4, 1),
    ADD COLUMN braco_esquerdo_contraido_cm numeric(4, 1),
    ADD COLUMN antebraco_direito_cm        numeric(4, 1),
    ADD COLUMN antebraco_esquerdo_cm       numeric(4, 1),
    ADD COLUMN punho_direito_cm            numeric(4, 1),
    ADD COLUMN punho_esquerdo_cm           numeric(4, 1),
    ADD COLUMN tornozelo_direito_cm        numeric(4, 1),
    ADD COLUMN tornozelo_esquerdo_cm       numeric(4, 1),
    ADD COLUMN unidade                     varchar(3)  NOT NULL DEFAULT 'CM',
    ADD COLUMN origem                      varchar(12) NOT NULL DEFAULT 'PROFISSIONAL',
    ADD COLUMN responsavel_id              uuid,
    DROP CONSTRAINT ux_avaliacao_fisica_aluno_data,
    DROP CONSTRAINT ck_avaliacao_fisica_medidas,
    DROP CONSTRAINT ck_avaliacao_fisica_alguma_medida,
    ADD CONSTRAINT ux_avaliacao_fisica_aluno_data_origem UNIQUE (aluno_id, data, origem),
    ADD CONSTRAINT ux_avaliacao_fisica_consultoria_id UNIQUE (consultoria_id, id),
    ADD CONSTRAINT ck_avaliacao_fisica_unidade CHECK (unidade IN ('CM', 'POL')),
    ADD CONSTRAINT ck_avaliacao_fisica_origem CHECK (origem IN ('PROFISSIONAL', 'ALUNO'));
-- As faixas por unidade (5 a 300 cm, 2 a 120 polegadas) são do serviço; aqui só o piso e o teto das duas.
ALTER TABLE avaliacao_fisica
    ADD CONSTRAINT ck_avaliacao_fisica_medidas CHECK (
        coalesce(least(braco_direito_cm, braco_esquerdo_cm, peitoral_cm, cintura_cm, abdomen_cm, quadril_cm, coxa_direita_cm,
                       coxa_esquerda_cm, panturrilha_direita_cm, panturrilha_esquerda_cm, pescoco_cm, ombro_cm,
                       braco_direito_contraido_cm, braco_esquerdo_contraido_cm, antebraco_direito_cm, antebraco_esquerdo_cm,
                       punho_direito_cm, punho_esquerdo_cm, tornozelo_direito_cm, tornozelo_esquerdo_cm), 2) >= 2
        AND coalesce(greatest(braco_direito_cm, braco_esquerdo_cm, peitoral_cm, cintura_cm, abdomen_cm, quadril_cm, coxa_direita_cm,
                              coxa_esquerda_cm, panturrilha_direita_cm, panturrilha_esquerda_cm, pescoco_cm, ombro_cm,
                              braco_direito_contraido_cm, braco_esquerdo_contraido_cm, antebraco_direito_cm, antebraco_esquerdo_cm,
                              punho_direito_cm, punho_esquerdo_cm, tornozelo_direito_cm, tornozelo_esquerdo_cm), 300) <= 300);
