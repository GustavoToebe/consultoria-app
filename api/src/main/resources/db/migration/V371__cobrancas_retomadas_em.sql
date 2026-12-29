-- Dia (Brasília) em que a consultoria voltou de um teste grátis encerrado: a rotina de cobranças recomeça da competência
-- corrente e não cria as dos meses parados. Nula = nunca parou.
ALTER TABLE direitos_locais ADD COLUMN cobrancas_retomadas_em date;
