-- Pastas a renovar do Início (PastaRepository.aRenovar): só as abertas, não arquivadas e com fim, filtradas por fim <= hoje + 7.
-- As outras duas consultas quentes do Início já têm índice com as mesmas colunas desde a V001 e não ganham cópia:
-- ix_exec_consultoria_recebido (execucao_serie: consultoria_id, recebido_em DESC) e ix_atualizacao_painel
-- (atualizacao: consultoria_id, estado, data_atualizacao). Tabela pequena hoje: sem CONCURRENTLY (o Flyway roda em transação).
CREATE INDEX IF NOT EXISTS ix_pasta_plano_ativas_fim ON public.pasta_plano (consultoria_id, fim)
    WHERE arquivado = false AND concluida_em IS NULL AND fim IS NOT NULL;
