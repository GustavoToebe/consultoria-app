-- Volta atrás da V617 (docs/planos/cuidados-de-saude.md): o plano é corrigir para a frente. Se a API anterior rodar depois da V617,
-- o que ela gravar em lesao_aluno não aparece nos cuidados. Rodar este arquivo depois, já com a API nova no ar:
--   psql -v ON_ERROR_STOP=1 -f scripts/manutencao/copiar-lesoes-para-cuidados.sql   (com o papel dono das tabelas)
-- Pode rodar quantas vezes precisar. Só devolve contagens, nunca conteúdo (dado de saúde):
--   inseridas             lesões novas que viraram cuidado (mesmo id);
--   atualizadas           cuidados ainda como a cópia (versao 0) que passaram a ter o que a lesão diz agora;
--   mantidas_diferentes   cuidados editados no sistema novo (versao > 0) e diferentes da lesão: ficam como estão, conferir à mão;
--   anonimizados_com_dado cuidados e liberações de aluno anonimizado que sobraram depois do apagamento abaixo: tem de ser 0.
-- Não volta: cuidado excluído no sistema novo (a auditoria CUIDADO_REMOVIDO, guardada por 1 ano, diz quais).
-- NÃO cobre: lesão excluída pela API anterior (o cuidado continua; excluir à mão na ficha).
BEGIN;
LOCK TABLE lesao_aluno IN SHARE MODE;

-- Aluno anonimizado pela API anterior, que não conhece as tabelas novas: apaga o que sobrou; o anexo vai para a fila de remoção.
INSERT INTO foto_remocao (objeto, consultoria_id)
SELECT l.id, l.consultoria_id FROM liberacao_medica l
JOIN aluno a ON a.consultoria_id = l.consultoria_id AND a.id = l.aluno_id
WHERE a.anonimizado_em IS NOT NULL AND l.arquivo_tipo IS NOT NULL
ON CONFLICT DO NOTHING;
DELETE FROM liberacao_medica d USING aluno a
WHERE d.consultoria_id = a.consultoria_id AND d.aluno_id = a.id AND a.anonimizado_em IS NOT NULL;
DELETE FROM cuidado_saude c USING aluno a
WHERE c.consultoria_id = a.consultoria_id AND c.aluno_id = a.id AND a.anonimizado_em IS NOT NULL;

WITH origem AS (
    -- O mesmo de-para da V617.
    SELECT l.id, l.consultoria_id, l.aluno_id, l.descricao AS o_que, coalesce(g.regiao, 'OUTRA') AS regiao,
           CASE WHEN g.regiao IS NULL THEN l.regiao END AS regiao_texto, g.lado, l.data_inicio AS inicio, l.data_fim AS fim,
           CASE l.situacao WHEN 'RECUPERADA' THEN 'RESOLVIDO' ELSE 'CONFIRMADO' END AS situacao,
           l.situacao = 'EM_RECUPERACAO' AS em_recuperacao, l.observacao AS anotacao_interna, l.registrado_por, l.criado_em,
           coalesce(btrim(l.observacao), '') <> '' AND l.situacao <> 'RECUPERADA' AS a_revisar
    FROM lesao_aluno l
    JOIN aluno a ON a.consultoria_id = l.consultoria_id AND a.id = l.aluno_id AND a.anonimizado_em IS NULL
    LEFT JOIN (VALUES
        ('Ombro', 'OMBRO', NULL), ('Ombro direito', 'OMBRO', 'DIREITO'), ('Ombro esquerdo', 'OMBRO', 'ESQUERDO'),
        ('Ombro (ambos os lados)', 'OMBRO', 'AMBOS'),
        ('Cotovelo', 'COTOVELO', NULL), ('Cotovelo direito', 'COTOVELO', 'DIREITO'), ('Cotovelo esquerdo', 'COTOVELO', 'ESQUERDO'),
        ('Cotovelo (ambos os lados)', 'COTOVELO', 'AMBOS'),
        ('Punho', 'PUNHO', NULL), ('Punho direito', 'PUNHO', 'DIREITO'), ('Punho esquerdo', 'PUNHO', 'ESQUERDO'),
        ('Punho (ambos os lados)', 'PUNHO', 'AMBOS'),
        ('Cervical', 'CERVICAL', NULL), ('Lombar', 'LOMBAR', NULL),
        ('Quadril', 'QUADRIL', NULL), ('Quadril direito', 'QUADRIL', 'DIREITO'), ('Quadril esquerdo', 'QUADRIL', 'ESQUERDO'),
        ('Quadril (ambos os lados)', 'QUADRIL', 'AMBOS'),
        ('Joelho', 'JOELHO', NULL), ('Joelho direito', 'JOELHO', 'DIREITO'), ('Joelho esquerdo', 'JOELHO', 'ESQUERDO'),
        ('Joelho (ambos os lados)', 'JOELHO', 'AMBOS'),
        ('Tornozelo', 'TORNOZELO', NULL), ('Tornozelo direito', 'TORNOZELO', 'DIREITO'), ('Tornozelo esquerdo', 'TORNOZELO', 'ESQUERDO'),
        ('Tornozelo (ambos os lados)', 'TORNOZELO', 'AMBOS')
    ) AS g(texto, regiao, lado) ON g.texto = l.regiao
),
atualizadas AS (
    -- versao não sobe: o cuidado continua sendo a cópia, e uma segunda volta atrás ainda o atualiza.
    UPDATE cuidado_saude c
    SET o_que = o.o_que, regiao = o.regiao, regiao_texto = o.regiao_texto, lado = o.lado, inicio = o.inicio, fim = o.fim,
        situacao = o.situacao, em_recuperacao = o.em_recuperacao, anotacao_interna = o.anotacao_interna, anotacao_a_revisar = o.a_revisar
    FROM origem o
    WHERE c.consultoria_id = o.consultoria_id AND c.id = o.id AND c.aluno_id = o.aluno_id AND c.versao = 0
      AND (c.o_que, c.regiao, c.regiao_texto, c.lado, c.inicio, c.fim, c.situacao, c.em_recuperacao, c.anotacao_interna)
          IS DISTINCT FROM
          (o.o_que, o.regiao, o.regiao_texto, o.lado, o.inicio, o.fim, o.situacao, o.em_recuperacao, o.anotacao_interna)
    RETURNING 1
),
inseridas AS (
    INSERT INTO cuidado_saude (id, consultoria_id, aluno_id, tipo, o_que, regiao, regiao_texto, lado, inicio, fim, situacao,
                               em_recuperacao, anotacao_interna, anotacao_a_revisar, origem, informado_por, informado_em, confirmado_por, confirmado_em)
    SELECT o.id, o.consultoria_id, o.aluno_id, 'LESAO', o.o_que, o.regiao, o.regiao_texto, o.lado, o.inicio, o.fim, o.situacao,
           o.em_recuperacao, o.anotacao_interna, o.a_revisar, 'FICHA', o.registrado_por, o.criado_em, o.registrado_por, o.criado_em
    FROM origem o
    WHERE NOT EXISTS (SELECT 1 FROM cuidado_saude c WHERE c.id = o.id)
      AND NOT EXISTS (SELECT 1 FROM auditoria a WHERE a.consultoria_id = o.consultoria_id AND a.acao = 'CUIDADO_REMOVIDO'
                      AND a.entidade_id = o.id)
    RETURNING 1
)
SELECT (SELECT count(*) FROM inseridas) AS inseridas,
       (SELECT count(*) FROM atualizadas) AS atualizadas,
       (SELECT count(*) FROM cuidado_saude c JOIN origem o ON c.consultoria_id = o.consultoria_id AND c.id = o.id
        WHERE c.versao > 0
          AND (c.o_que, c.regiao, c.regiao_texto, c.lado, c.inicio, c.fim, c.situacao, c.em_recuperacao, c.anotacao_interna)
              IS DISTINCT FROM
              (o.o_que, o.regiao, o.regiao_texto, o.lado, o.inicio, o.fim, o.situacao, o.em_recuperacao, o.anotacao_interna)
       ) AS mantidas_diferentes,
       (SELECT count(*) FROM (
            SELECT consultoria_id, aluno_id FROM cuidado_saude
            UNION ALL SELECT consultoria_id, aluno_id FROM liberacao_medica
        ) d JOIN aluno a ON a.consultoria_id = d.consultoria_id AND a.id = d.aluno_id AND a.anonimizado_em IS NOT NULL
       ) AS anonimizados_com_dado;

COMMIT;
