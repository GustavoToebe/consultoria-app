-- E-mail de boas-vindas ao virar cliente (22/12, docs/planos/reformulacao-fluxo-central.md, decisão 8). A marca garante um envio só.
-- Coluna nula e sem preenchimento (expand/contract): quem já era ATIVA não vira transição e por isso não recebe.
ALTER TABLE direitos_locais ADD COLUMN boas_vindas_cliente_em timestamptz;
