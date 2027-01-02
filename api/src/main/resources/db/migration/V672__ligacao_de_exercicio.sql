-- Troca de exercício (item 52, partes 1 a 3; número provisório): a ligação de um nome digitado no treino com um exercício
-- da biblioteca fica AO LADO do plano (a versão publicada não muda). Vale por nome dentro de um plano do aluno ou de um
-- modelo. Desfazer não apaga a linha: o aparelho sem internet ainda pode mandar o id desfeito.
-- O exercício ligado não pode ser apagado (o desfazer da planilha o conta como em uso); o resto sai junto com o dono.
-- Deploy sem queda: tabela nova com as FKs juntas no fim; nas tabelas que já existem, só coluna nula e sem FK.
CREATE TABLE ligacao_de_exercicio (
    id             uuid         PRIMARY KEY,
    consultoria_id uuid         NOT NULL,
    aluno_id       uuid,
    plano_id       uuid,
    receita_id     uuid,
    nome           varchar(160) NOT NULL,
    nome_chave     varchar(160) NOT NULL,
    cardio         boolean      NOT NULL,
    exercicio_id   uuid         NOT NULL,
    criada_por     uuid         NOT NULL,
    criada_em      timestamptz  NOT NULL,
    -- Só no modelo: os uids dos itens que esta ligação marcou (o desfazer tira só esses).
    itens          uuid[],
    desfeita_por   uuid,
    desfeita_em    timestamptz,
    CONSTRAINT ck_ligacao_de_exercicio_onde CHECK (
        (receita_id IS NULL AND aluno_id IS NOT NULL AND plano_id IS NOT NULL)
        OR (receita_id IS NOT NULL AND aluno_id IS NULL AND plano_id IS NULL))
);

-- Um nome ativo por plano; no modelo, um por nome e exercício (dois treinadores confirmando juntos não ligam duas vezes).
CREATE UNIQUE INDEX ux_ligacao_de_exercicio_plano ON ligacao_de_exercicio (consultoria_id, plano_id, nome_chave, cardio)
    WHERE desfeita_em IS NULL AND plano_id IS NOT NULL;
CREATE UNIQUE INDEX ux_ligacao_de_exercicio_receita ON ligacao_de_exercicio (consultoria_id, receita_id, nome_chave, cardio, exercicio_id)
    WHERE desfeita_em IS NULL AND receita_id IS NOT NULL;
CREATE INDEX ix_ligacao_de_exercicio_plano ON ligacao_de_exercicio (consultoria_id, plano_id);
CREATE INDEX ix_ligacao_de_exercicio_aluno ON ligacao_de_exercicio (consultoria_id, aluno_id);
CREATE INDEX ix_ligacao_de_exercicio_exercicio ON ligacao_de_exercicio (consultoria_id, exercicio_id);

ALTER TABLE ligacao_de_exercicio
    ADD CONSTRAINT fk_ligacao_de_exercicio_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_ligacao_de_exercicio_plano FOREIGN KEY (plano_id)
        REFERENCES plano_treino (id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_ligacao_de_exercicio_receita FOREIGN KEY (receita_id)
        REFERENCES receita (id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_ligacao_de_exercicio_exercicio FOREIGN KEY (consultoria_id, exercicio_id)
        REFERENCES exercicio (consultoria_id, id);

-- A etiqueta que uma ligação pôs no que o aluno já tinha registrado (ou registrou depois): é por ela que o desfazer devolve só
-- o que a ligação marcou.
ALTER TABLE execucao_serie ADD COLUMN ligacao_id uuid;
ALTER TABLE registro_cardio ADD COLUMN ligacao_id uuid;
ALTER TABLE nota_de_exercicio ADD COLUMN ligacao_id uuid;
