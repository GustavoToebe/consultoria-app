-- Atualizações recorrentes dentro da pasta, passo 1 (aditivo; plano docs/planos/atualizacoes-recorrentes-11-12.md, 2.2 e 2.4).
-- O código atual continua igual com ela: não insere linha ABERTA, não tira o UNIQUE (pasta_id) da atualizacao nem a coluna
-- pasta_plano.questionario_id, e item_id fica nulo nas linhas que o código antigo criar até a V153 (MATCH SIMPLE e NULLs
-- distintos deixam passar). A V153 repete o preenchimento, liga essas linhas e fecha.

-- Alvo da FK composta do item.
ALTER TABLE public.pasta_plano ADD CONSTRAINT pasta_plano_consultoria_id_id_key UNIQUE (consultoria_id, id);

-- Item da lista de atualizações. pasta_id nulo = item da lista padrão da consultoria (a que toda pasta nova recebe).
CREATE TABLE public.atualizacao_item (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL REFERENCES public.consultoria (id) ON DELETE CASCADE,
    pasta_id        uuid,
    tipo            varchar(10) NOT NULL CONSTRAINT ck_atualizacao_item_tipo CHECK (tipo IN ('FIM', 'SEMANAS', 'MENSAL', 'DATA')),
    semanas         smallint,
    data            date,
    -- Nulo = o questionário do aluno.
    questionario_id uuid,
    -- "Vale desde" das recorrentes: ocorrência anterior a este dia não nasce.
    criado_em       timestamptz NOT NULL DEFAULT now(),
    -- Item de pasta removido fica: as enviadas continuam apontando para ele.
    removido_em     timestamptz,
    CONSTRAINT ck_atualizacao_item_semanas CHECK (
        (tipo = 'SEMANAS' AND semanas BETWEEN 1 AND 12) OR (tipo <> 'SEMANAS' AND semanas IS NULL)),
    CONSTRAINT ck_atualizacao_item_data CHECK ((tipo = 'DATA') = (data IS NOT NULL)),
    CONSTRAINT ck_atualizacao_item_data_so_na_pasta CHECK (pasta_id IS NOT NULL OR tipo <> 'DATA'),
    CONSTRAINT atualizacao_item_consultoria_id_pasta_id_id_key UNIQUE (consultoria_id, pasta_id, id),
    CONSTRAINT fk_atualizacao_item_pasta FOREIGN KEY (consultoria_id, pasta_id)
        REFERENCES public.pasta_plano (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_atualizacao_item_questionario FOREIGN KEY (consultoria_id, questionario_id)
        REFERENCES public.questionario (consultoria_id, id) ON DELETE SET NULL (questionario_id)
);

CREATE INDEX ix_atualizacao_item_pasta ON public.atualizacao_item (pasta_id) WHERE removido_em IS NULL;
-- Um "No fim do período" vivo por pasta e um na lista padrão de cada consultoria.
CREATE UNIQUE INDEX ux_atualizacao_item_fim_da_pasta ON public.atualizacao_item (pasta_id)
    WHERE tipo = 'FIM' AND removido_em IS NULL AND pasta_id IS NOT NULL;
CREATE UNIQUE INDEX ux_atualizacao_item_fim_padrao ON public.atualizacao_item (consultoria_id)
    WHERE tipo = 'FIM' AND pasta_id IS NULL;

-- Toda pasta (arquivada ou não) vira o item "No fim do período", com o questionário dela e o criado_em da pasta.
INSERT INTO public.atualizacao_item (id, consultoria_id, pasta_id, tipo, questionario_id, criado_em)
SELECT gen_random_uuid(), p.consultoria_id, p.id, 'FIM', p.questionario_id, p.criado_em
FROM public.pasta_plano p;

-- Lista padrão: só o "No fim do período", com o questionário do aluno. Para as consultorias novas, o gatilho.
CREATE FUNCTION public.criar_atualizacoes_padrao_consultoria(cid uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
begin
 insert into public.atualizacao_item (id, consultoria_id, tipo) values (gen_random_uuid(), cid, 'FIM')
 on conflict do nothing;
end; $$;

CREATE FUNCTION public.consultoria_atualizacoes_padrao() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin perform public.criar_atualizacoes_padrao_consultoria(new.id); return new; end; $$;

CREATE TRIGGER consultoria_atualizacoes_padrao AFTER INSERT ON public.consultoria
    FOR EACH ROW EXECUTE FUNCTION public.consultoria_atualizacoes_padrao();

SELECT public.criar_atualizacoes_padrao_consultoria(id) FROM public.consultoria;

-- A ocorrência: item da mesma pasta (a FK composta nunca deixa apontar para a lista padrão nem para outra pasta) e sequência
-- (0 em FIM e DATA, 1..n nas recorrentes).
ALTER TABLE public.atualizacao ADD COLUMN item_id uuid;
ALTER TABLE public.atualizacao ADD COLUMN sequencia integer NOT NULL DEFAULT 0;

-- Cada linha existente (enviada, revisada ou com aviso de atraso) é a ocorrência do FIM da pasta dela. O join pela consultoria
-- também, porque a FK antiga atualizacao_pasta_id_fkey é simples: linha incoerente ficaria nula, sem derrubar a FK composta.
UPDATE public.atualizacao a SET item_id = i.id
FROM public.atualizacao_item i
WHERE i.pasta_id = a.pasta_id AND i.consultoria_id = a.consultoria_id AND i.tipo = 'FIM' AND i.removido_em IS NULL;

ALTER TABLE public.atualizacao ADD CONSTRAINT fk_atualizacao_item FOREIGN KEY (consultoria_id, pasta_id, item_id)
    REFERENCES public.atualizacao_item (consultoria_id, pasta_id, id) NOT VALID;
ALTER TABLE public.atualizacao VALIDATE CONSTRAINT fk_atualizacao_item;
ALTER TABLE public.atualizacao ADD CONSTRAINT atualizacao_item_id_sequencia_key UNIQUE (item_id, sequencia);
