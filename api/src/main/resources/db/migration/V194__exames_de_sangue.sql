-- Exames de sangue do aluno (21/12/2026, docs/planos/exames-de-sangue-21-12.md). Número PROVISÓRIO: renumerar no merge com a main.
-- Aditiva (blue-green): só tabelas novas, índices nelas e, no fim, as FKs em ALTER (o classificador aceita como compatível).
-- Dado de saúde: o laudo fica no bucket das fotos (consultorias/<consultoria>/exames/<id>.pdf|jpg, só UUIDs) e aqui só os metadados e os
-- valores como o laudo traz. O app só organiza e mostra: não há coluna de interpretação; "fora da faixa" só existe quando o
-- PRÓPRIO laudo marca. Nenhum destes valores vai a log nem a auditoria. Sai com o aluno (cascade) e na anonimização.
-- A permissão (EXAME_LER, EXAME_ALTERAR) vem do catálogo em Java: o Administrador (acesso total) já a tem; os demais perfis ganham
-- pelo editor de perfis (nenhuma linha de perfil_permissao muda aqui, para a migration seguir aditiva).
CREATE TABLE exame (
    id              uuid        PRIMARY KEY,
    consultoria_id  uuid        NOT NULL,
    aluno_id        uuid        NOT NULL,
    data_coleta     date        NOT NULL,
    laboratorio     varchar(120),
    -- Quem enviou o exame e quem já conferiu os valores (o aluno não altera valor depois de CONFERIDO).
    origem          varchar(10) NOT NULL,
    situacao        varchar(20) NOT NULL,
    conferido_em    timestamptz,
    -- O original (PDF ou JPEG) no bucket; nulos juntos quando o exame é só cadastro manual.
    arquivo_tipo    varchar(10),
    arquivo_tamanho integer,
    versao          bigint      NOT NULL DEFAULT 0,
    criado_em       timestamptz NOT NULL DEFAULT now(),
    atualizado_em   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_exame_origem CHECK (origem IN ('ALUNO', 'TREINADOR')),
    CONSTRAINT ck_exame_situacao CHECK (situacao IN ('ENVIADO_PELO_ALUNO', 'CONFERIDO')),
    CONSTRAINT ck_exame_conferido CHECK ((situacao = 'CONFERIDO') = (conferido_em IS NOT NULL)),
    CONSTRAINT ck_exame_arquivo CHECK ((arquivo_tipo IS NULL) = (arquivo_tamanho IS NULL)
        AND (arquivo_tipo IS NULL OR arquivo_tipo IN ('PDF', 'JPEG'))),
    CONSTRAINT ck_exame_laboratorio CHECK (laboratorio IS NULL OR btrim(laboratorio) <> ''),
    CONSTRAINT uq_exame_consultoria_id UNIQUE (consultoria_id, id)
);
CREATE INDEX ix_exame_aluno ON exame (consultoria_id, aluno_id, data_coleta DESC);

CREATE TABLE exame_marcador (
    id                     uuid         PRIMARY KEY,
    consultoria_id         uuid         NOT NULL,
    exame_id               uuid         NOT NULL,
    aluno_id               uuid         NOT NULL,
    ordem                  smallint     NOT NULL,
    nome                   varchar(120) NOT NULL,
    -- Nome sem acento, em minúsculas e com espaços simples: junta o mesmo marcador entre exames (histórico por marcador).
    nome_chave             varchar(120) NOT NULL,
    -- O valor como está no laudo; o número só existe quando ele é um número (gráfico), nunca calculado nem corrigido.
    valor                  varchar(40)  NOT NULL,
    valor_numerico         numeric(14,4),
    unidade                varchar(30),
    faixa_do_laudo         varchar(80),
    -- Só vira true quando o laudo marca o valor (asterisco, H/L, negrito); o app nunca calcula.
    fora_da_faixa_no_laudo boolean      NOT NULL DEFAULT false,
    CONSTRAINT ck_exame_marcador_texto CHECK (btrim(nome) <> '' AND btrim(nome_chave) <> '' AND btrim(valor) <> ''),
    CONSTRAINT ck_exame_marcador_ordem CHECK (ordem >= 0)
);
CREATE INDEX ix_exame_marcador_exame ON exame_marcador (consultoria_id, exame_id, ordem);
CREATE INDEX ix_exame_marcador_aluno ON exame_marcador (consultoria_id, aluno_id, nome_chave);

ALTER TABLE exame ADD CONSTRAINT fk_exame_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
ALTER TABLE exame_marcador ADD CONSTRAINT fk_exame_marcador_exame FOREIGN KEY (consultoria_id, exame_id)
    REFERENCES exame (consultoria_id, id) ON DELETE CASCADE;
