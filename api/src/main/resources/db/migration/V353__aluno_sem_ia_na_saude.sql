-- Opção da ficha "Não usar IA com os dados de saúde deste aluno": desligada por padrão. Número provisório (renumerar no merge).
ALTER TABLE aluno ADD COLUMN sem_ia_na_saude boolean NOT NULL DEFAULT false;
