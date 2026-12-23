-- Link da chamada do compromisso online e a resposta do aluno ("Vou" / "Não posso"). Só aditiva: colunas nulas.
-- Sem CHECK: constraint em tabela que já existe sai como "quebra" (docs/regras/api-migrations.md); quem valida é a API.
ALTER TABLE compromisso ADD COLUMN link_chamada varchar(500);
ALTER TABLE compromisso_aluno ADD COLUMN confirmacao varchar(10);
