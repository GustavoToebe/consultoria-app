-- Medida (px) de cada foto do mural, para a tela reservar o espaço antes de a foto chegar. Gravada no envio; nula nas
-- antigas (preencher exigiria ler os bytes, e isso não se faz em migration). Número provisório: renumerar no merge.
ALTER TABLE comunidade_mural_foto
    ADD COLUMN largura integer,
    ADD COLUMN altura integer;
