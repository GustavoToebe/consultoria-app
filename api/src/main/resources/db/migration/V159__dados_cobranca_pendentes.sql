ALTER TABLE consultoria ADD COLUMN dados_cobranca_pendentes boolean NOT NULL DEFAULT false;

UPDATE consultoria c
   SET dados_cobranca_pendentes = true
 WHERE EXISTS (
           SELECT 1
             FROM direitos_locais d
            WHERE d.consultoria_id = c.id
              AND d.situacao = 'TRIAL'
       )
   AND NOT EXISTS (
           SELECT 1
             FROM usuario u
            WHERE u.consultoria_id = c.id
              AND u.papel = 'TREINADOR'
              AND u.telefone IS NOT NULL
              AND btrim(u.telefone) <> ''
       );
