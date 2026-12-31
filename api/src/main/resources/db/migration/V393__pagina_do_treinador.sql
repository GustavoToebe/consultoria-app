-- Página pública do treinador: "O que você recebe" (lista de {icone, texto} em JSON) e o plano que ele destaca.
-- Só colunas nulas, sem CHECK nem FK (em tabela que já existe sairiam como quebra): a regra é da API, e plano que sai de cena
-- simplesmente não destaca.
ALTER TABLE perfil_profissional
    ADD COLUMN oferta jsonb,
    ADD COLUMN plano_destacado_id uuid;
