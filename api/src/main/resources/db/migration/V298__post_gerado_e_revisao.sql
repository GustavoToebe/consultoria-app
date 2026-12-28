-- Criador de posts (docs/planos/criador-de-posts-24-12.md, B2): o post escrito pela IA e a revisão antes de baixar. Só aditiva;
-- sem CHECK nem FK de propósito (constraint em tabela que já existe quebra o deploy sem queda): quem confere é a API.
-- geracao_situacao: GERANDO, CONCLUIDA, FALHOU ou RECUSADA. textos_da_ia: o que a IA escreveu com número, como ela escreveu.
-- fontes_usadas: fica vazia até as fontes do Over existirem.
ALTER TABLE post_editorial ADD COLUMN geracao_situacao character varying(10);
ALTER TABLE post_editorial ADD COLUMN escrito_por_ia boolean NOT NULL DEFAULT false;
ALTER TABLE post_editorial ADD COLUMN revisado_em timestamp with time zone;
ALTER TABLE post_editorial ADD COLUMN revisado_por uuid;
ALTER TABLE post_editorial ADD COLUMN textos_da_ia jsonb;
ALTER TABLE post_editorial ADD COLUMN fontes_usadas jsonb;
