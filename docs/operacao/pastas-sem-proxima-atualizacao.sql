-- Hotfix de 28/12 (docs/planos/proxima-atualizacao.md): pastas sem a próxima atualização. SÓ LEITURA, só contagem.
-- "Em uso" é a regra de PastaVigente: a pasta do treino ativo ou, sem ele, a da dieta ativa; do aluno, não arquivada.
-- Uso: psql "$URL" -f pastas-sem-proxima-atualizacao.sql
BEGIN TRANSACTION READ ONLY;

WITH em_uso AS (
    SELECT p.id, p.consultoria_id, p.fim
    FROM aluno a
    JOIN LATERAL (
        SELECT COALESCE(
            (SELECT t.pasta_id FROM plano_treino t WHERE t.consultoria_id = a.consultoria_id AND t.aluno_id = a.id AND t.ativo),
            (SELECT d.pasta_id FROM plano_dieta d WHERE d.consultoria_id = a.consultoria_id AND d.aluno_id = a.id AND d.ativo)
        ) AS pasta_id
    ) v ON true
    JOIN pasta_plano p ON p.id = v.pasta_id AND p.consultoria_id = a.consultoria_id AND p.aluno_id = a.id
    WHERE NOT p.arquivado AND p.fim >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
)
SELECT
    -- O pedido: item de atualização ativo e nenhuma ocorrência aberta. Inclui pasta sã (respondida um dia antes, na data certa).
    count(*) FILTER (WHERE NOT EXISTS (
        SELECT 1 FROM atualizacao x WHERE x.consultoria_id = e.consultoria_id AND x.pasta_id = e.id AND x.estado = 'ABERTA'
    )) AS sem_ocorrencia_aberta,
    -- As afetadas de verdade pelo fim do período: FIM vivo e nenhuma linha dele na data do fim.
    count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM atualizacao_item i WHERE i.consultoria_id = e.consultoria_id AND i.pasta_id = e.id
           AND i.tipo = 'FIM' AND i.removido_em IS NULL
           AND NOT EXISTS (SELECT 1 FROM atualizacao x WHERE x.consultoria_id = i.consultoria_id AND x.item_id = i.id
                              AND (x.data_atualizacao = e.fim OR x.estado = 'ABERTA'))
    )) AS sem_a_do_fim,
    -- Com recorrente e sem nenhuma aberta (o comando de criar, no plano, cobre também quem ainda tem outra aberta).
    count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM atualizacao_item i WHERE i.consultoria_id = e.consultoria_id AND i.pasta_id = e.id
           AND i.tipo IN ('SEMANAS', 'MENSAL') AND i.removido_em IS NULL
    ) AND NOT EXISTS (
        SELECT 1 FROM atualizacao x WHERE x.consultoria_id = e.consultoria_id AND x.pasta_id = e.id AND x.estado = 'ABERTA'
    )) AS recorrentes_sem_aberta
FROM em_uso e
WHERE EXISTS (SELECT 1 FROM atualizacao_item i WHERE i.consultoria_id = e.consultoria_id AND i.pasta_id = e.id AND i.removido_em IS NULL);

ROLLBACK;
