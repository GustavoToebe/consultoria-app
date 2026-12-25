-- Over, montar treino e dieta com prévia (A4, docs/planos/over-do-treinador-24-12.md). Só aditiva: a proposta de plano novo é a mesma
-- linha da prévia, marcada em "novo", com o "Por que assim", as fontes e o que falta escolher em "explicacao" (dado sensível: nunca em
-- log nem auditoria). plano_id guarda um identificador provisório até a pessoa aplicar.
ALTER TABLE agente_proposta_de_plano
    ADD COLUMN novo boolean NOT NULL DEFAULT false,
    ADD COLUMN explicacao jsonb;
