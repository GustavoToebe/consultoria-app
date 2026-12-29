-- "Em alta" dos Posts (docs/planos/posts-materiais-e-estilos.md, parte 7). Número provisório.
-- Só aditiva: duas tabelas novas, globais (sem consultoria_id: a mesma lista para todas, sem dado de ninguém).

-- Os vídeos da busca diária no YouTube. A linha do dia nasce antes da busca (itens vazio): a chave primária garante uma busca só
-- por dia, entre réplicas e reinícios. Guarda de 7 dias (as regras do YouTube pedem no máximo 30).
CREATE TABLE em_alta_do_dia (
    data      date        PRIMARY KEY,
    itens     jsonb       NOT NULL DEFAULT '[]',
    criada_em timestamptz NOT NULL DEFAULT now()
);

-- Os escolhidos pela equipe: o retrato que veio da Central, numa linha só.
CREATE TABLE em_alta_da_equipe (
    unica boolean PRIMARY KEY DEFAULT true CHECK (unica),
    itens jsonb   NOT NULL
);
