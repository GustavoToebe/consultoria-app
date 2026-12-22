-- Tipo do compromisso da agenda (consulta, retorno, avaliação ou outro). Só aditiva: os já marcados ficam OUTRO.
-- Sem CHECK: constraint em tabela que já existe sai como "quebra" (docs/regras/api-migrations.md); quem valida é o enum da API.
ALTER TABLE compromisso ADD COLUMN tipo varchar(20) NOT NULL DEFAULT 'OUTRO';
