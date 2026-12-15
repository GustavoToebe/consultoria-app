-- Saída durável para a Central (14/12/2026): o cadastro de treinador grava, na mesma transação da consultoria, o pedido de registro
-- do teste de 7 dias (contrato 6.8, tipo TESTE_REGISTRAR); um entregador o envia com a Idempotency-Key = id da consultoria e repete
-- em 5xx, rede e 401. Tabela global (a entrega roda fora de qualquer consultoria; toda consulta filtra consultoria_id explícito).
-- O corpo congela o pedido (nome e e-mail do administrador, que o contrato exige): a repetição sai idêntica, e ele é apagado
-- (corpo nulo) ao entregar ou ao falhar de vez, então nenhum dado pessoal fica aqui depois do fim.
-- A FK sai por último (ALTER) para a migration ser aditiva e o classificador a aceitar como compatível com o blue-green.
CREATE TABLE central_saida (
    id             uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    tipo           varchar(30) NOT NULL,
    situacao       varchar(10) NOT NULL DEFAULT 'PENDENTE',
    corpo          text,
    slug_base      varchar(80),
    slug_n         smallint    NOT NULL DEFAULT 1,
    tentativas     integer     NOT NULL DEFAULT 0,
    proxima_em     timestamptz NOT NULL DEFAULT now(),
    reservado_ate  timestamptz,
    ultimo_codigo  varchar(60),
    criado_em      timestamptz NOT NULL DEFAULT now(),
    atualizado_em  timestamptz NOT NULL DEFAULT now(),
    entregue_em    timestamptz,
    CONSTRAINT ck_central_saida_tipo CHECK (tipo IN ('TESTE_REGISTRAR')),
    CONSTRAINT ck_central_saida_situacao CHECK (situacao IN ('PENDENTE', 'ENTREGUE', 'FALHOU')),
    CONSTRAINT ck_central_saida_slug_n CHECK (slug_n BETWEEN 1 AND 5),
    CONSTRAINT ck_central_saida_corpo CHECK ((situacao = 'PENDENTE') = (corpo IS NOT NULL))
);
CREATE UNIQUE INDEX ux_central_saida_consultoria_tipo ON central_saida (consultoria_id, tipo);
CREATE INDEX ix_central_saida_pendente ON central_saida (proxima_em) WHERE situacao = 'PENDENTE';
ALTER TABLE central_saida ADD CONSTRAINT fk_central_saida_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE;
