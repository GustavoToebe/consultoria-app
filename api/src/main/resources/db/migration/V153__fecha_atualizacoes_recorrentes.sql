-- Atualizações recorrentes dentro da pasta, passo 2 (fecha; plano docs/planos/atualizacoes-recorrentes-11-12.md, 2.4).
-- Vai junto com o código novo: toda ocorrência passa a ser uma linha de atualizacao (a ABERTA nasce pelo sincronizar da
-- pasta), então a pasta sem linha deixa de existir. Repete o preenchimento da V152 de forma idempotente para o que o código
-- antigo gravou entre os dois deploys. Não apaga pasta_plano.questionario_id (fica sem mapeamento; sai no passo 5).

-- Pasta criada pelo código antigo depois da V152 (sem nenhum item): ganha o "No fim do período" com o questionário dela.
INSERT INTO public.atualizacao_item (id, consultoria_id, pasta_id, tipo, questionario_id, criado_em)
SELECT gen_random_uuid(), p.consultoria_id, p.id, 'FIM', p.questionario_id, p.criado_em
FROM public.pasta_plano p
WHERE NOT EXISTS (SELECT 1 FROM public.atualizacao_item i WHERE i.pasta_id = p.id);

-- O código antigo trocava o questionário na pasta: o FIM fica com o valor de agora.
UPDATE public.atualizacao_item i SET questionario_id = p.questionario_id
FROM public.pasta_plano p
WHERE i.pasta_id = p.id AND i.consultoria_id = p.consultoria_id AND i.tipo = 'FIM' AND i.removido_em IS NULL
  AND i.questionario_id IS DISTINCT FROM p.questionario_id;

-- Linhas que o código antigo criou depois da V152 (envio ou aviso de atraso): ocorrência do FIM da pasta delas.
UPDATE public.atualizacao a SET item_id = i.id
FROM public.atualizacao_item i
WHERE a.item_id IS NULL AND i.pasta_id = a.pasta_id AND i.consultoria_id = a.consultoria_id
  AND i.tipo = 'FIM' AND i.removido_em IS NULL;

-- A ocorrência que o código antigo calculava sem gravar: pasta não arquivada, com fim e sem linha ganha a ABERTA do FIM,
-- com a data no fim (a mesma conta de hoje no painel e nos Números).
INSERT INTO public.atualizacao (id, consultoria_id, aluno_id, pasta_id, item_id, sequencia, data_atualizacao, estado, respostas)
SELECT gen_random_uuid(), p.consultoria_id, p.aluno_id, p.id, i.id, 0, p.fim, 'ABERTA', '{}'::jsonb
FROM public.pasta_plano p
JOIN public.atualizacao_item i ON i.pasta_id = p.id AND i.consultoria_id = p.consultoria_id AND i.tipo = 'FIM'
  AND i.removido_em IS NULL
WHERE NOT p.arquivado AND p.fim IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.atualizacao a WHERE a.pasta_id = p.id);

-- Toda linha é uma ocorrência de um item; mais de uma por pasta.
ALTER TABLE public.atualizacao ALTER COLUMN item_id SET NOT NULL;
ALTER TABLE public.atualizacao DROP CONSTRAINT atualizacao_pasta_id_key;
CREATE INDEX ix_atualizacao_pasta ON public.atualizacao (pasta_id);
