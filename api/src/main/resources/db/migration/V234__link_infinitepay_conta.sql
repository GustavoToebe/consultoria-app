-- A conta (InfiniteTag) que gerou cada link de pagamento da InfinitePay. A referência é o order_nsu (cobranca_aluno.id ou
-- inscricao_cobranca.id, por isso sem FK para eles). Guardada para o pagamento de um link antigo, depois de a consultoria
-- trocar a conta, ser conferido na conta certa em vez de terminar IGNORADO. Número provisório: renumerar no merge.
CREATE TABLE link_infinitepay (
    consultoria_id uuid        NOT NULL,
    referencia     uuid        NOT NULL,
    conta          varchar(60) NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (consultoria_id, referencia, conta)
);
ALTER TABLE link_infinitepay
    ADD CONSTRAINT fk_link_infinitepay_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
