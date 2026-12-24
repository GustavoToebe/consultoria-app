-- Google Agenda (docs/planos/google-agenda.md, decisão 4 de 23/12): evento pessoal e retorno de interessado também vão para
-- o Google do dono ou responsável. A fila passa a dizer de onde é o item; a coluna compromisso_id guarda o id de qualquer
-- uma das origens (uuid, não colide). OCORRENCIA = linha de evento_agenda_excecao (ocorrência remarcada de uma série).
ALTER TABLE google_agenda_fila ADD COLUMN origem varchar(12) NOT NULL DEFAULT 'COMPROMISSO';
ALTER TABLE google_agenda_fila ADD CONSTRAINT ck_google_agenda_fila_origem
    CHECK (origem IN ('COMPROMISSO', 'EVENTO', 'OCORRENCIA', 'RETORNO'));

-- Mesma regra do gatilho do compromisso (V233): só entra quem tem agenda no Google; mudança nova sobe a geração.
CREATE FUNCTION public.google_agenda_enfileirar(cid uuid, usuarios uuid[], item uuid, de_onde varchar) RETURNS void
    LANGUAGE sql
    AS $$
    insert into google_agenda_fila (consultoria_id, conexao_id, compromisso_id, origem)
    select c.consultoria_id, c.id, item, de_onde from google_agenda_conexao c
    where c.consultoria_id = cid and c.usuario_id = any (usuarios) and c.agenda_id is not null and c.encerrar_em is null
    on conflict (conexao_id, compromisso_id) do update
        set geracao = google_agenda_fila.geracao + 1, tentativas = 0, proxima_tentativa = now();
$$;

-- Evento pessoal. As ocorrências alteradas herdam campos da série, então vão junto; na exclusão o gatilho é BEFORE
-- porque, depois do cascade, a exceção já não acha o dono.
CREATE FUNCTION public.google_agenda_marcar_evento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
    linha evento_agenda%rowtype;
begin
    if tg_op = 'DELETE' then linha := old; else linha := new; end if;
    perform google_agenda_enfileirar(linha.consultoria_id, array[linha.dono_id], linha.id, 'EVENTO');
    perform google_agenda_enfileirar(linha.consultoria_id, array[linha.dono_id], x.id, 'OCORRENCIA')
    from evento_agenda_excecao x where x.consultoria_id = linha.consultoria_id and x.evento_id = linha.id;
    return linha;
end; $$;

CREATE TRIGGER evento_agenda_google_agenda AFTER INSERT OR UPDATE ON public.evento_agenda
    FOR EACH ROW EXECUTE FUNCTION public.google_agenda_marcar_evento();
CREATE TRIGGER evento_agenda_google_agenda_exclusao BEFORE DELETE ON public.evento_agenda
    FOR EACH ROW EXECUTE FUNCTION public.google_agenda_marcar_evento();

-- Ocorrência cancelada, alterada ou desfeita: muda a série (datas de exceção) e o evento avulso da própria ocorrência.
CREATE FUNCTION public.google_agenda_marcar_ocorrencia() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
    linha evento_agenda_excecao%rowtype;
    dono uuid;
begin
    if tg_op = 'DELETE' then linha := old; else linha := new; end if;
    select dono_id into dono from evento_agenda where consultoria_id = linha.consultoria_id and id = linha.evento_id;
    if found then
        perform google_agenda_enfileirar(linha.consultoria_id, array[dono], linha.evento_id, 'EVENTO');
        perform google_agenda_enfileirar(linha.consultoria_id, array[dono], linha.id, 'OCORRENCIA');
    end if;
    return null;
end; $$;

CREATE TRIGGER evento_agenda_excecao_google_agenda AFTER INSERT OR UPDATE OR DELETE ON public.evento_agenda_excecao
    FOR EACH ROW EXECUTE FUNCTION public.google_agenda_marcar_ocorrencia();

-- Retorno de interessado: o responsável de agora e o de antes.
CREATE FUNCTION public.google_agenda_marcar_retorno() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
    linha inscricao_retorno%rowtype;
    anterior uuid;
begin
    if tg_op = 'DELETE' then linha := old; else linha := new; end if;
    anterior := linha.responsavel_id;
    if tg_op = 'UPDATE' then anterior := old.responsavel_id; end if;
    perform google_agenda_enfileirar(linha.consultoria_id, array[linha.responsavel_id, anterior], linha.id, 'RETORNO');
    return null;
end; $$;

CREATE TRIGGER inscricao_retorno_google_agenda AFTER INSERT OR UPDATE OR DELETE ON public.inscricao_retorno
    FOR EACH ROW EXECUTE FUNCTION public.google_agenda_marcar_retorno();

-- Encerrar ou reabrir o atendimento tira ou devolve os retornos pendentes (a Agenda só mostra os das abertas).
CREATE FUNCTION public.google_agenda_marcar_atendimento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
    perform google_agenda_enfileirar(r.consultoria_id, array[r.responsavel_id], r.id, 'RETORNO')
    from inscricao_retorno r
    where r.consultoria_id = new.consultoria_id and r.inscricao_id = new.id and r.concluido_em is null;
    return null;
end; $$;

CREATE TRIGGER inscricao_google_agenda AFTER UPDATE OF situacao ON public.inscricao
    FOR EACH ROW WHEN (old.situacao IS DISTINCT FROM new.situacao)
    EXECUTE FUNCTION public.google_agenda_marcar_atendimento();
