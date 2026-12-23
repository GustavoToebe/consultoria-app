-- Google Agenda, só ida (docs/planos/google-agenda.md): cada membro liga a própria conta e os compromissos em que ele é o
-- responsável vão para uma agenda separada no Google dele. O token de renovação fica cifrado (AES-256-GCM); do pedido de
-- autorização em andamento fica só o hash do "state". Número provisório: renumerar no merge.
CREATE TABLE google_agenda_conexao (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    consultoria_id    uuid NOT NULL,
    usuario_id        uuid NOT NULL,
    estado_hash       varchar(64),
    estado_expira_em  timestamptz,
    token_cifrado     text,              -- nulo = não conectado
    agenda_id         text,              -- id da agenda "Overtraining" no Google
    erro              varchar(30),       -- por que deixou de sincronizar (a tela pede para conectar de novo)
    encerrar_em       timestamptz,       -- desconexão pedida: o job apaga a agenda, revoga e apaga a linha
    tentativas        integer NOT NULL DEFAULT 0,
    proxima_tentativa timestamptz NOT NULL DEFAULT now(),
    criado_em         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_google_agenda_conexao_usuario UNIQUE (consultoria_id, usuario_id),
    CONSTRAINT ux_google_agenda_conexao_id UNIQUE (consultoria_id, id),
    CONSTRAINT fk_google_agenda_conexao_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE
);

-- O que mudou e ainda não foi ao Google: só ids. O job lê o estado atual do compromisso e grava ou apaga o evento, então
-- uma linha por compromisso basta. Sem FK ao compromisso de propósito: o apagado também precisa sair do Google.
CREATE TABLE google_agenda_fila (
    consultoria_id    uuid NOT NULL,
    conexao_id        uuid NOT NULL,
    compromisso_id    uuid NOT NULL,
    geracao           bigint NOT NULL DEFAULT 1,   -- sobe a cada mudança: o envio em curso não apaga a mudança nova
    tentativas        integer NOT NULL DEFAULT 0,
    proxima_tentativa timestamptz NOT NULL DEFAULT now(),
    reservado_ate     timestamptz,
    PRIMARY KEY (conexao_id, compromisso_id),
    CONSTRAINT fk_google_agenda_fila_conexao FOREIGN KEY (consultoria_id, conexao_id)
        REFERENCES google_agenda_conexao (consultoria_id, id) ON DELETE CASCADE
);
CREATE INDEX ix_google_agenda_fila_proxima ON google_agenda_fila (proxima_tentativa);

-- A fila nasce na MESMA transação de qualquer mudança do compromisso (marcar, remarcar, cancelar, excluir, anonimizar),
-- sem HTTP. Só entra quem tem agenda no Google: conectado ou com o acesso retirado (a agenda é reaproveitada na volta e
-- precisa do que mudou). Com o recurso desligado não há conexão e nada é escrito.
CREATE FUNCTION public.google_agenda_marcar() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
    linha compromisso%rowtype;
    anterior uuid;
begin
    if tg_op = 'DELETE' then linha := old; else linha := new; end if;
    anterior := linha.responsavel_id;
    if tg_op = 'UPDATE' then anterior := old.responsavel_id; end if;
    insert into google_agenda_fila (consultoria_id, conexao_id, compromisso_id)
    select c.consultoria_id, c.id, linha.id from google_agenda_conexao c
    where c.consultoria_id = linha.consultoria_id and c.usuario_id in (linha.responsavel_id, anterior)
      and c.agenda_id is not null and c.encerrar_em is null
    on conflict (conexao_id, compromisso_id) do update
        set geracao = google_agenda_fila.geracao + 1, tentativas = 0, proxima_tentativa = now();
    return null;
end; $$;

CREATE TRIGGER compromisso_google_agenda AFTER INSERT OR UPDATE OR DELETE ON public.compromisso
    FOR EACH ROW EXECUTE FUNCTION public.google_agenda_marcar();
