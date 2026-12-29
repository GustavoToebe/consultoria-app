-- Página pública da consultoria: o que ela escreve sobre si e o que escolhe mostrar. Só colunas em vitrine_configuracao (uma linha por
-- consultoria), nulas ou com padrão literal. Nada é publicado sozinho: "consultoria_publicada" é uma chave própria (a da loja não vale),
-- e o número de alunos e o preço nascem desligados. "secoes" é a lista ordenada das seções à mostra (JSON); nula = a ordem padrão.
ALTER TABLE vitrine_configuracao
    ADD COLUMN consultoria_publicada boolean NOT NULL DEFAULT false,
    ADD COLUMN apresentacao          varchar(600),
    ADD COLUMN especialidades        varchar(200),
    -- Sem acento e em minúsculas, como a busca compara (Buscas.semAcento).
    ADD COLUMN especialidades_busca  varchar(200),
    ADD COLUMN atende_online         boolean NOT NULL DEFAULT false,
    ADD COLUMN atende_presencial     boolean NOT NULL DEFAULT false,
    ADD COLUMN cidade                varchar(80),
    ADD COLUMN cidade_busca          varchar(80),
    ADD COLUMN uf                    varchar(2),
    ADD COLUMN atende_desde          integer,
    ADD COLUMN mostrar_alunos        boolean NOT NULL DEFAULT false,
    ADD COLUMN mostrar_preco         boolean NOT NULL DEFAULT false,
    ADD COLUMN secoes                jsonb;
