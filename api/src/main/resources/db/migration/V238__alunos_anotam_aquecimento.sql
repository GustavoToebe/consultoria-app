-- "Alunos anotam aquecimento e feeder": um interruptor só, da consultoria, no lugar do "pedir registro" de cada tipo
-- (somenteGuia = false na metodologia). Quem já o tinha ligado em algum tipo de aquecimento ou preparação começa ligado.
ALTER TABLE consultoria ADD COLUMN alunos_anotam_aquecimento boolean NOT NULL DEFAULT false;

UPDATE consultoria c SET alunos_anotam_aquecimento = true
WHERE EXISTS (SELECT 1 FROM receita r
              WHERE r.consultoria_id = c.id AND r.tipo = 'METODOLOGIA'
                AND jsonb_path_exists(r.conteudo,
                    '$.tipos[*] ? ((@.papel == "AQUECIMENTO" || @.papel == "PREPARACAO") && @.somenteGuia == false)'));
