-- Lista de espera da landing de pré-lançamento (www.overtraining.app; docs/planos/landing-lista-de-espera.md).
-- Tabela global, sem consultoria: quem entra aqui ainda não é cliente. Nome, e-mail e WhatsApp são dado pessoal: guardados por
-- 12 meses desde a última atualização (a limpeza diária apaga o resto) e nunca em log. Sem IP. Um registro por e-mail: o envio
-- repetido atualiza os dados.
CREATE TABLE lista_de_espera (
    id                    uuid PRIMARY KEY,
    nome                  varchar(80) NOT NULL,
    email                 varchar(254) NOT NULL,
    -- Só dígitos: 55, DDD e o número (10 ou 11 dígitos nacionais).
    whatsapp              varchar(13) NOT NULL CONSTRAINT ck_lista_de_espera_whatsapp CHECK (whatsapp ~ '^55[0-9]{10,11}$'),
    alunos                integer NOT NULL CONSTRAINT ck_lista_de_espera_alunos CHECK (alunos BETWEEN 0 AND 5000),
    utm_source            varchar(100),
    utm_medium            varchar(100),
    utm_campaign          varchar(100),
    utm_content           varchar(100),
    referrer              varchar(300),
    consentimento_em      timestamptz NOT NULL,
    consentimento_versao  varchar(40) NOT NULL,
    situacao              varchar(12) NOT NULL DEFAULT 'NOVO'
        CONSTRAINT ck_lista_de_espera_situacao CHECK (situacao IN ('NOVO', 'AVISADO', 'CONVERTIDO', 'REMOVIDO')),
    criado_em             timestamptz NOT NULL DEFAULT now(),
    atualizado_em         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_lista_de_espera_email ON lista_de_espera (lower(email));
CREATE INDEX ix_lista_de_espera_atualizado_em ON lista_de_espera (atualizado_em);
