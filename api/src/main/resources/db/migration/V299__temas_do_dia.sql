-- Criador de posts (docs/planos/criador-de-posts-24-12.md, B3): os temas de hoje. Só aditiva (tabela nova).
-- Global, sem consultoria: a mesma rotina diária vale para todas e nada daqui tem dado de ninguém.
-- A linha do dia nasce antes da busca (temas vazio): a chave primária garante uma busca só por dia, entre réplicas e reinícios.
CREATE TABLE tema_do_dia (
    data      date        PRIMARY KEY,
    temas     jsonb       NOT NULL DEFAULT '[]',
    criada_em timestamptz NOT NULL DEFAULT now()
);
