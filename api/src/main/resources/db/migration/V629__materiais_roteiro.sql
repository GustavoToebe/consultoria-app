-- Vídeo dos Posts com a marca (docs/planos/posts-materiais-e-estilos.md, parte 6c). Renumerada de V626.
-- Só aditiva: coluna nula numa tabela global (V561). O JSON com os tempos e os títulos das cenas da base de vídeo.
ALTER TABLE material ADD COLUMN roteiro text;
