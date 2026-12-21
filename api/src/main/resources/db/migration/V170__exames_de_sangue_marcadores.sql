-- Marcadores (valores) dos exames de sangue, 21/12/2026 (docs/planos/exames-de-sangue-21-12.md). Número PROVISÓRIO: renumerar no merge com a main.
-- Aditiva: tabela nova, índices nela e a FK em ALTER no fim. Dado de saúde: nenhum valor vai a log nem a auditoria; sai com o exame (cascade).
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

ALTER TABLE exame_marcador ADD CONSTRAINT fk_exame_marcador_exame FOREIGN KEY (consultoria_id, exame_id)
    REFERENCES exame (consultoria_id, id) ON DELETE CASCADE;
