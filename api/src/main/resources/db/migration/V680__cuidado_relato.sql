-- Cuidados de saúde, A2 (docs/planos/cuidados-de-saude.md): a dor informada no treino pode chegar depois (sem internet), então o
-- relato guarda o dia do aparelho e a chave que impede o reenvio de duplicar. Só aditiva: duas colunas nulas.
ALTER TABLE cuidado_evento ADD COLUMN id_no_aparelho uuid;
ALTER TABLE cuidado_evento ADD COLUMN em date;
