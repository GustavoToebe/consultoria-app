-- Aparelho e anilhas por lado (21/12, plano docs/planos/registro-e-acompanhamento-21-12.md, passo 2; número PROVISÓRIO, a
-- coordenadora renumera no merge com a origin/main).
-- A série guarda a cópia da montagem daquele dia (aparelho, ajustes e anilhas de cada lado); a carga continua em kg. Coluna
-- nula e sem CHECK (expand/contract, 14/12): quem confere é o `SincronizacaoService` (RegrasDeMontagem), que recusa o registro.
ALTER TABLE execucao_serie ADD COLUMN montagem jsonb;
