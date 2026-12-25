-- Over do treinador, A3 (docs/planos/over-do-treinador-24-12.md). Número PROVISÓRIO: renumerar no merge. Só aditiva: a seção do
-- "Como eu trabalho" (nula = vale o grupo da categoria antiga, nada é copiado) e a chave "Sugerir coisas novas".
ALTER TABLE agente_preferencia ADD COLUMN secao varchar(16);
ALTER TABLE agente_configuracao ADD COLUMN sugestoes_ativas boolean NOT NULL DEFAULT true;
