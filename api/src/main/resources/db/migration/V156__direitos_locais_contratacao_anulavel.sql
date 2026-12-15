-- Teste de 7 dias dos treinadores (14/12/2026): a linha local de direitos pode existir antes da contratação da Central
-- (situação TRIAL com vigente_ate, gravada aqui). O provisionamento e o PUT de direitos da Central assumem essa linha e
-- gravam o contratacao_id. Só tira o NOT NULL: nenhuma linha muda.
ALTER TABLE direitos_locais ALTER COLUMN contratacao_id DROP NOT NULL;
