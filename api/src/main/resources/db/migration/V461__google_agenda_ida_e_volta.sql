-- Google Agenda, ida e volta (docs/planos/google-agenda.md, 29/12): o que liga um item daqui a um evento da agenda
-- "Overtraining", o que mudou no Google e espera decisão, e o andamento da leitura. Só aditiva. Número provisório: renumerar no
-- merge. Título e local não são guardados aqui (só o hash), salvo o local da mudança que a pessoa ainda vai decidir.
-- O código curto que a tela mostra: leva ao registro, sem título, nome ou e-mail. Sem FK: sai sozinho em 180 dias.
CREATE TABLE google_agenda_erro (
    codigo         varchar(12) PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    usuario_id     uuid NOT NULL,
    tipo           varchar(40) NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE google_agenda_vinculo (
    consultoria_id   uuid NOT NULL,
    conexao_id       uuid NOT NULL,
    evento_id        text NOT NULL,          -- id do evento no Google
    origem           varchar(12) NOT NULL,   -- COMPROMISSO, EVENTO, OCORRENCIA, RETORNO, FORA (só leitura) ou FORA_SERIE
    item_id          uuid,                   -- o item daqui; nulo só em FORA_SERIE
    nasceu_no_google boolean NOT NULL DEFAULT false,
    serie_id         text,                   -- instância ou cópia só de leitura: id do evento "pai" no Google
    titulo_hash      varchar(64),
    local_hash       varchar(64),
    quando           text,                   -- nulo = o que está no app manda (enviar de novo)
    expandido_em     date,                   -- FORA_SERIE: quando as ocorrências foram copiadas
    -- Compromisso ou retorno mudado ou apagado no Google, à espera de decisão (nada é aplicado sozinho).
    mudou_em         timestamptz,
    mudou_apagado    boolean,
    mudou_data       date,
    mudou_hora       time,
    mudou_duracao    integer,
    mudou_local      varchar(120),
    PRIMARY KEY (conexao_id, evento_id),
    CONSTRAINT ck_google_agenda_vinculo_origem
        CHECK (origem IN ('COMPROMISSO', 'EVENTO', 'OCORRENCIA', 'RETORNO', 'FORA', 'FORA_SERIE'))
);
CREATE UNIQUE INDEX ux_google_agenda_vinculo_item ON google_agenda_vinculo (conexao_id, item_id) WHERE item_id IS NOT NULL;
-- A FK trava a conexão: daqui para baixo, só ALTER (regra do classificador de migrations).
ALTER TABLE google_agenda_vinculo ADD CONSTRAINT fk_google_agenda_vinculo_conexao FOREIGN KEY (consultoria_id, conexao_id)
    REFERENCES google_agenda_conexao (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE google_agenda_conexao ADD COLUMN mostrar_titulo boolean NOT NULL DEFAULT true;
ALTER TABLE google_agenda_conexao ADD COLUMN conectado_em timestamptz;
ALTER TABLE google_agenda_conexao ADD COLUMN sync_token text;
ALTER TABLE google_agenda_conexao ADD COLUMN sincronizado_em timestamptz;
ALTER TABLE google_agenda_conexao ADD COLUMN proxima_leitura timestamptz NOT NULL DEFAULT now();
ALTER TABLE google_agenda_conexao ADD COLUMN ocupada_ate timestamptz;
ALTER TABLE google_agenda_conexao ADD COLUMN falha varchar(30);
ALTER TABLE google_agenda_conexao ADD COLUMN falha_codigo varchar(12);
-- Evento que o app só mostra (repetição ou duração que ele não representa): edite no Google.
ALTER TABLE evento_agenda ADD COLUMN somente_google boolean NOT NULL DEFAULT false;
