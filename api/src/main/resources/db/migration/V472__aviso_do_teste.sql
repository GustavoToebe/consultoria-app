-- Janela do fim do teste grátis (PR 2, docs/planos/teste-gratis-avisos-e-fim.md): o dia (Brasília) em que ela já saiu para a
-- pessoa, para aparecer uma vez por dia em qualquer aparelho. Número provisório: renumerar no merge. Só aditiva.
ALTER TABLE usuario ADD COLUMN aviso_do_teste_em date;
