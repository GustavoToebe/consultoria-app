-- Marcação da dieta passa a ser por refeição (decisão de 18/12): o aluno marca a refeição inteira, não item por item.
-- `refeicoes_marcadas` guarda, por refeição marcada no dia, o `refeicaoUid` e os valores do momento (kcal e macros).
-- A coluna `marcados` (por item, V163) fica como está, sem leitura nem escrita daqui para frente, e nada é apagado.
-- Sem backfill de propósito: a marcação por item nunca chegou a aluno em produção; se houver linha, ela continua na tabela
-- e é apagada junto com o resto na anonimização e em "Excluir minha conta".
ALTER TABLE marcacao_da_dieta ADD COLUMN refeicoes_marcadas jsonb NOT NULL DEFAULT '[]';
