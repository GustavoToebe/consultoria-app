-- Fontes do nome da marca (09/12): oito estilos novos além de PADRAO, METAL, ESPORTIVA e CONDENSADA. Só alarga a lista;
-- as linhas que já existem continuam valendo (NOT VALID + VALIDATE: a conferência não trava as escritas da tabela).
ALTER TABLE consultoria DROP CONSTRAINT consultoria_fonte_titulo_check;
ALTER TABLE consultoria ADD CONSTRAINT consultoria_fonte_titulo_check CHECK (fonte_titulo IN (
    'PADRAO', 'METAL', 'ESPORTIVA', 'CONDENSADA',
    'BLOCO', 'IMPACTO', 'VELOCIDADE', 'TECNICA', 'MILITAR', 'GOTICA', 'PINCEL', 'UNIVERSITARIA'
)) NOT VALID;
ALTER TABLE consultoria VALIDATE CONSTRAINT consultoria_fonte_titulo_check;
