-- Autorização do próprio aluno para a consultoria usar em posts o que ele escreveu nas atualizações (docs/planos/criador-de-posts-24-12.md,
-- item 45). Nulo = não autorizado: nasce desligada para todos. A versão é a do texto que ele aceitou. Só aditiva.
ALTER TABLE aluno
    ADD COLUMN feedback_em_post_autorizado_em timestamptz,
    ADD COLUMN feedback_em_post_versao integer;
