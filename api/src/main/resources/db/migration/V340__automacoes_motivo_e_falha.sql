-- Automações, passo 3B (23/12/2026; docs/planos/videos-plano-unico-23-12.md). Só aditiva (duas colunas nulas, sem FK).
-- `motivo`: por que o aviso saiu da fila sem ser enviado. `falhou_em`: a última rodada da regra que falhou (nulo quando a
-- rodada seguinte passa).
ALTER TABLE automacao_entrega ADD COLUMN motivo varchar(20);
ALTER TABLE automacao_regra ADD COLUMN falhou_em timestamptz;
