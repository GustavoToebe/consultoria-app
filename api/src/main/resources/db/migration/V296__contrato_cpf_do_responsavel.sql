-- Contrato digital, S12 (docs/planos/contrato-digital.md). Número provisório (V296): renumerar no merge e acertar os totais dos testes.
-- Hash lento (PasswordEncoder) do CPF do responsável no momento de gerar. Nulo no contrato do aluno e nos anteriores. Sem CHECK de propósito:
-- coluna nula, aditiva, para o deploy blue-green.
ALTER TABLE contrato_aluno ADD COLUMN responsavel_cpf_hash text;
