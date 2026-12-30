-- Lançamento que se repete (todo mês, todo ano ou parcelado): o modelo e até onde já foi criado. Só a próxima ocorrência existe
-- adiante; "ultimo_numero" impede recriar a que o treinador apagou. Só tabela nova. Número provisório.
CREATE TABLE serie_de_lancamento (
    id               uuid PRIMARY KEY,
    consultoria_id   uuid NOT NULL,
    repeticao        varchar(9) NOT NULL CONSTRAINT ck_serie_lancamento_repeticao CHECK (repeticao IN ('MENSAL', 'ANUAL', 'PARCELADO')),
    parcelas         integer CONSTRAINT ck_serie_lancamento_parcelas CHECK (parcelas BETWEEN 2 AND 24),
    ancora           date NOT NULL,
    numero_da_ancora integer NOT NULL,
    ultimo_numero    integer NOT NULL,
    encerrada_em     timestamptz,
    descricao        varchar(120) NOT NULL,
    valor_centavos   bigint NOT NULL CONSTRAINT ck_serie_lancamento_valor CHECK (valor_centavos > 0),
    categoria_id     uuid,
    categoria        varchar(60),
    conta_id         uuid,
    para_quem        varchar(120),
    forma            varchar(13),
    observacao       varchar(300),
    criado_por       uuid,
    criado_em        timestamptz NOT NULL DEFAULT now(),
    versao           bigint NOT NULL DEFAULT 0
);
CREATE INDEX ix_serie_lancamento_ativa ON serie_de_lancamento (consultoria_id) WHERE encerrada_em IS NULL;

ALTER TABLE serie_de_lancamento
    ADD CONSTRAINT fk_serie_lancamento_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_serie_lancamento_categoria FOREIGN KEY (consultoria_id, categoria_id)
        REFERENCES categoria_financeira (consultoria_id, id) ON DELETE SET NULL (categoria_id),
    ADD CONSTRAINT fk_serie_lancamento_conta FOREIGN KEY (consultoria_id, conta_id)
        REFERENCES conta_financeira (consultoria_id, id) ON DELETE SET NULL (conta_id),
    ADD CONSTRAINT fk_serie_lancamento_criado_por FOREIGN KEY (consultoria_id, criado_por)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (criado_por);
