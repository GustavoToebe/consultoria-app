-- Prazo de acesso do aluno (E5, docs/planos/videos-plano-unico-23-12.md): teste ou liberação por fora, com data final
-- inclusiva. Número provisório: renumerar no merge e acertar as contagens dos testes de migration. Só aditiva.
ALTER TABLE aluno ADD COLUMN acesso_ate date;
ALTER TABLE aluno ADD COLUMN acesso_origem varchar(10);
-- Contrato criado depois desta hora substitui o prazo (a conversão não precisa mexer no Financeiro).
ALTER TABLE aluno ADD COLUMN acesso_definido_em timestamptz;
-- Versão da oferta por onde a inscrição entrou (a tabela vem na V249; sem FK para o deploy seguir sem parada).
ALTER TABLE inscricao ADD COLUMN oferta_id uuid;
