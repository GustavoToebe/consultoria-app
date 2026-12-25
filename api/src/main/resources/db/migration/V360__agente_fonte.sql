-- Over do treinador, A1 Fontes (docs/planos/over-do-treinador-24-12.md). Número PROVISÓRIO: renumerar no merge. Só aditiva: tabela
-- nova, índice e, no fim, a FK. O texto da fonte fica em agente_fonte_trecho, já sem CPF, e-mail, telefone, CEP e nome completo de aluno.
CREATE TABLE agente_fonte (
    id                uuid PRIMARY KEY,
    consultoria_id    uuid NOT NULL,
    pedido_id         uuid NOT NULL,
    nome              varchar(120) NOT NULL,
    tipo              varchar(16) NOT NULL,
    situacao          varchar(8) NOT NULL,
    motivo            varchar(200),
    resumo            varchar(800),
    perguntas         jsonb NOT NULL,
    usar_em_treinos   boolean NOT NULL,
    usar_em_dietas    boolean NOT NULL,
    usar_em_posts     boolean NOT NULL,
    ligada            boolean NOT NULL,
    ocultado          jsonb NOT NULL,
    nomes_a_conferir  jsonb NOT NULL,
    confirmado_por    uuid NOT NULL,
    confirmado_em     timestamptz NOT NULL,
    caracteres        integer NOT NULL,
    paginas           integer,
    creditos_gastos   bigint NOT NULL,
    tarefa            varchar(8),
    tentativas        integer NOT NULL,
    reserva_id        uuid,
    reservada_ate     timestamptz,
    enviada_em        timestamptz NOT NULL,
    versao            bigint NOT NULL,
    CONSTRAINT uq_agente_fonte_consultoria UNIQUE (consultoria_id, id),
    CONSTRAINT uq_agente_fonte_pedido UNIQUE (consultoria_id, pedido_id),
    CONSTRAINT ck_agente_fonte_tipo CHECK (tipo IN ('PDF', 'DOCX', 'PLANILHA', 'TEXTO', 'IMAGEM', 'PDF_ESCANEADO')),
    CONSTRAINT ck_agente_fonte_situacao CHECK (situacao IN ('LENDO', 'PRONTA', 'FALHOU')),
    CONSTRAINT ck_agente_fonte_tarefa CHECK (tarefa IN ('LEITURA', 'RESUMO'))
);
CREATE INDEX ix_agente_fonte_tarefa ON agente_fonte (consultoria_id, enviada_em) WHERE tarefa IS NOT NULL;

ALTER TABLE agente_fonte
    ADD CONSTRAINT fk_agente_fonte_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE;
