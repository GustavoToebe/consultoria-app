-- Dicionário único por tipo (docs/planos/leitura-com-ia-e-dicionario-22-12.md, L1). Número PROVISÓRIO: renumerar no merge.
-- Refaz os tipos (EXERCICIO, ALIMENTO, MOBILIDADE, MARCADOR) e os termos com a mesma comparação da API (sem acento, caixa nem
-- pontuação; alimento sem plural: ChaveDoTermo). Em repetidos fica o mais novo. `quebra` no classificador (UPDATE e DELETE).
DELETE FROM importacao_apelido_consultoria
 WHERE tipo NOT LIKE 'EXERCICIO%' AND tipo NOT LIKE 'ALIMENTO%' AND tipo NOT LIKE 'MOBILIDADE%' AND tipo NOT LIKE 'MARCADOR%';

CREATE TEMPORARY TABLE dicionario_novo ON COMMIT DROP AS
SELECT id, consultoria_id, criado_em,
       CASE WHEN tipo LIKE 'EXERCICIO%' THEN 'EXERCICIO' WHEN tipo LIKE 'ALIMENTO%' THEN 'ALIMENTO'
            WHEN tipo LIKE 'MOBILIDADE%' THEN 'MOBILIDADE' ELSE 'MARCADOR' END AS tipo,
       btrim(regexp_replace(regexp_replace(normalize(lower(termo_original), NFD), U&'[\0300-\036F]', '', 'g'),
                            '[^a-z0-9]+', ' ', 'g')) AS chave
  FROM importacao_apelido_consultoria;

UPDATE dicionario_novo SET chave = regexp_replace(chave, '\m([a-z0-9]{3,})s\M', '\1', 'g') WHERE tipo = 'ALIMENTO';

DELETE FROM importacao_apelido_consultoria a
 USING (SELECT id, chave, row_number() OVER (PARTITION BY consultoria_id, tipo, chave ORDER BY criado_em DESC, id) AS posicao
          FROM dicionario_novo) n
 WHERE a.id = n.id AND (n.posicao > 1 OR n.chave = '');

-- Primeiro um valor provisório único: a ordem das linhas não pode esbarrar no UNIQUE no meio da troca.
UPDATE importacao_apelido_consultoria SET termo_normalizado = id::text;
UPDATE importacao_apelido_consultoria a SET tipo = n.tipo, termo_normalizado = n.chave FROM dicionario_novo n WHERE a.id = n.id;

-- Guarda o item da biblioteca quando o nome ensinado é de um único item: renomear deixa de perder a correção.
UPDATE importacao_apelido_consultoria a SET referencia_id = e.id
  FROM (SELECT consultoria_id, lower(nome) AS nome, (array_agg(id))[1] AS id FROM exercicio WHERE ativo
         GROUP BY consultoria_id, lower(nome) HAVING count(*) = 1) e
 WHERE a.tipo = 'EXERCICIO' AND a.referencia_id IS NULL AND e.consultoria_id = a.consultoria_id AND e.nome = lower(a.valor_mapeado);

UPDATE importacao_apelido_consultoria a SET referencia_id = e.id
  FROM (SELECT consultoria_id, lower(nome) AS nome, (array_agg(id))[1] AS id FROM alimento WHERE ativo
         GROUP BY consultoria_id, lower(nome) HAVING count(*) = 1) e
 WHERE a.tipo = 'ALIMENTO' AND a.referencia_id IS NULL AND e.consultoria_id = a.consultoria_id AND e.nome = lower(a.valor_mapeado);
