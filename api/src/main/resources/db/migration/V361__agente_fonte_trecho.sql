-- Over, A1 Fontes: o texto lido, por parte. Número PROVISÓRIO. Só aditiva. `busca` é o título e o texto sem acento e em minúsculas
-- (calculados pela API, sem extensão nova); `bloqueado` = trecho sobre hormônio ou ergogênico, que o Over não usa.
CREATE TABLE agente_fonte_trecho (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    fonte_id       uuid NOT NULL,
    ordem          integer NOT NULL,
    titulo         varchar(200),
    pagina         integer,
    texto          text NOT NULL,
    busca          text NOT NULL,
    bloqueado      boolean NOT NULL,
    versao         bigint NOT NULL
);
CREATE UNIQUE INDEX ux_agente_fonte_trecho_ordem ON agente_fonte_trecho (consultoria_id, fonte_id, ordem);
CREATE INDEX ix_agente_fonte_trecho_busca ON agente_fonte_trecho USING gin (to_tsvector('portuguese', busca));

ALTER TABLE agente_fonte_trecho
    ADD CONSTRAINT fk_agente_fonte_trecho_fonte FOREIGN KEY (consultoria_id, fonte_id)
        REFERENCES agente_fonte (consultoria_id, id) ON DELETE CASCADE;
