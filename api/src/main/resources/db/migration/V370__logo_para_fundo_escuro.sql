-- Criador de posts (docs/planos/criador-de-posts-24-12.md, B1): segunda logo, opcional, para fundo escuro. Só aditiva; sem CHECK de
-- propósito (constraint em tabela que já existe quebra o deploy sem queda): o tipo é conferido pela API, como o da primeira logo.
ALTER TABLE consultoria ADD COLUMN logo_escura bytea;
ALTER TABLE consultoria ADD COLUMN logo_escura_tipo character varying(20);
