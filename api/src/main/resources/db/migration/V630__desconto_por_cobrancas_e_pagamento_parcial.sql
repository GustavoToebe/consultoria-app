-- Item 24 parte 3 (docs/planos/financeiro-24-3-desconto-e-parcial.md; número provisório). Só colunas anuláveis, sem constraint nem
-- índice (deploy sem queda): a integridade é da API.
-- Parcial: a linha paga aponta a cobrança que segue aberta, e esta guarda quanto já recebeu em partes.
ALTER TABLE cobranca_aluno ADD COLUMN parcial_de_id uuid;
ALTER TABLE cobranca_aluno ADD COLUMN recebido_em_parte_centavos bigint;
-- Desconto pendente nas próximas mensalidades da contratação (um por vez; o motivo é texto do treinador).
ALTER TABLE contratacao_aluno ADD COLUMN desconto_valor_centavos bigint;
ALTER TABLE contratacao_aluno ADD COLUMN desconto_percentual numeric(5, 2);
ALTER TABLE contratacao_aluno ADD COLUMN desconto_quantidade smallint;
ALTER TABLE contratacao_aluno ADD COLUMN desconto_restantes smallint;
ALTER TABLE contratacao_aluno ADD COLUMN desconto_motivo varchar(300);
ALTER TABLE contratacao_aluno ADD COLUMN desconto_pedido_id uuid;
