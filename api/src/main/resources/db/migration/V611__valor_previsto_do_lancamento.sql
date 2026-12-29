-- "Marcar como paga" pode confirmar um valor diferente do previsto; o previsto fica aqui para o "Desfazer" devolvê-lo.
-- Só coluna nula (sem DEFAULT, índice nem CHECK), para subir sem queda. Número provisório.
ALTER TABLE lancamento_financeiro ADD COLUMN valor_previsto_centavos bigint;
