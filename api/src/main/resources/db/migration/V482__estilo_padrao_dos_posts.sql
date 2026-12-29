-- "Usar este estilo em tudo": o estilo em que os posts novos da consultoria começam. Aditiva; os cinco valores são
-- conferidos na API (PostsService).
ALTER TABLE consultoria ADD COLUMN estilo_dos_posts varchar(12) NOT NULL DEFAULT 'MINIMALISTA';
