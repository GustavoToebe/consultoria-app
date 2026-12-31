-- Banco e dados da conta (Financeiro, PR B). Titular, agência e número chegam cifrados pela API; o resto é código e enum.
-- Só colunas nulas. Número provisório.
ALTER TABLE conta_financeira
    ADD COLUMN banco_codigo varchar(3),
    ADD COLUMN modalidade varchar(10),
    ADD COLUMN titular_cifrado text,
    ADD COLUMN agencia_cifrada text,
    ADD COLUMN numero_cifrado text,
    ADD COLUMN pedido_id uuid;
