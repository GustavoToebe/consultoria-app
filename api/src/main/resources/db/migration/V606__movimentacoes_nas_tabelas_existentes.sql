-- Movimentações: só colunas nulas (sem DEFAULT, índice, FK nem CHECK), para subir sem queda. A aplicação valida as referências,
-- e a situação nula (linha antiga ou gravada pela API anterior) conta como paga quando a data não é futura; quem preenche o
-- legado é a RotinaDeLancamentos, não a migration. FK e índice ficam para um deploy seguinte. Número provisório.
ALTER TABLE lancamento_financeiro
    ADD COLUMN situacao         varchar(7),
    ADD COLUMN vencimento       date,
    ADD COLUMN categoria_id     uuid,
    ADD COLUMN conta_id         uuid,
    ADD COLUMN para_quem        varchar(120),
    ADD COLUMN forma            varchar(13),
    ADD COLUMN observacao       varchar(300),
    ADD COLUMN comprovante_id   uuid,
    ADD COLUMN comprovante_tipo varchar(4),
    ADD COLUMN pedido_id        uuid,
    ADD COLUMN serie_id         uuid,
    ADD COLUMN serie_numero     integer;

-- retencao_centavos: o valor fixo do split enviado ao Asaas quando a cobrança é criada lá; o netValue ainda não o desconta.
ALTER TABLE cobranca_aluno
    ADD COLUMN conta_id          uuid,
    ADD COLUMN retencao_centavos bigint;

ALTER TABLE inscricao_cobranca
    ADD COLUMN retencao_centavos bigint;
