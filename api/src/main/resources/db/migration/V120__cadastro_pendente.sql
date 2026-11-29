-- Pedido de cadastro de treinador à espera da confirmação por link no e-mail (docs/planos/confirmacao-de-email-no-cadastro.md).
-- Tabela global, sem consultoria: a consultoria e o usuário só nascem na confirmação. E-mail e nomes são dado pessoal, apagados
-- na confirmação e pela limpeza diária. Um pedido por e-mail: o novo substitui o anterior (código novo, o link antigo morre).
CREATE TABLE cadastro_pendente (
    id                uuid PRIMARY KEY,
    email             varchar(254) NOT NULL,
    nome_consultoria  varchar(120) NOT NULL,
    nome              varchar(120) NOT NULL,
    codigo_hash       character(64) NOT NULL CONSTRAINT ux_cadastro_pendente_codigo UNIQUE,
    expira_em         timestamptz NOT NULL,
    criado_em         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_cadastro_pendente_email ON cadastro_pendente (lower(email));
