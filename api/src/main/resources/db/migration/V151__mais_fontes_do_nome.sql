-- Mais fontes do nome da marca (10/12): ELEGANTE, ARREDONDADA, FUTURISTA e QUADRINHOS fecham a grade de 4x4 da Marca. Só
-- alarga a lista da V144, então as linhas que já existem passam no VALIDATE. O Flyway roda tudo numa transação e o DROP
-- CONSTRAINT já trava a tabela até o fim (o NOT VALID não alivia nada aqui); aceitável porque `consultoria` tem poucas linhas.
ALTER TABLE consultoria DROP CONSTRAINT consultoria_fonte_titulo_check;
ALTER TABLE consultoria ADD CONSTRAINT consultoria_fonte_titulo_check CHECK (fonte_titulo IN (
    'PADRAO', 'METAL', 'ESPORTIVA', 'CONDENSADA',
    'BLOCO', 'IMPACTO', 'VELOCIDADE', 'TECNICA', 'MILITAR', 'GOTICA', 'PINCEL', 'UNIVERSITARIA',
    'ELEGANTE', 'ARREDONDADA', 'FUTURISTA', 'QUADRINHOS'
)) NOT VALID;
ALTER TABLE consultoria VALIDATE CONSTRAINT consultoria_fonte_titulo_check;
