-- Registro do que o aluno fez no cardio (docs/planos/cardio-registro-e-imagem.md). Segundos e metros inteiros; ritmo e velocidade
-- são sempre calculados. Do plano = os quatro uids (um registro por série e dia); avulso = nenhum (pelo id). Excluir só marca
-- `removido`, para o reenvio offline não ressuscitar. Batimento, calorias e esforço são dado de saúde (LGPD).
-- Número provisório (V390): renumerar no merge e acertar os totais dos testes.
CREATE TABLE registro_cardio (
    id                      uuid PRIMARY KEY,
    consultoria_id          uuid         NOT NULL,
    aluno_id                uuid         NOT NULL,
    data                    date         NOT NULL,
    tipo                    varchar(30)  NOT NULL,
    plano_versao_id         uuid,
    sessao_uid              uuid,
    exercicio_uid           uuid,
    serie_uid               uuid,
    exercicio_id            uuid,
    duracao_seg             integer      NOT NULL,
    distancia_m             integer,
    inclinacao              numeric(4,1),
    nivel                   numeric(5,1),
    andares                 integer,
    batimento_medio         smallint,
    calorias                integer,
    esforco                 smallint,
    removido                boolean      NOT NULL DEFAULT false,
    alterado_no_aparelho_em timestamptz  NOT NULL,
    recebido_em             timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX ix_registro_cardio_aluno_data ON registro_cardio (consultoria_id, aluno_id, data);
CREATE UNIQUE INDEX ux_registro_cardio_serie_dia ON registro_cardio (consultoria_id, aluno_id, plano_versao_id, serie_uid, data)
    WHERE serie_uid IS NOT NULL;

ALTER TABLE registro_cardio ADD CONSTRAINT fk_registro_cardio_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
