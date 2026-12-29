-- Ranking para todos, perfil e elos (docs/planos/ranking-perfil-elos.md). Só aditiva.

-- Todos nascem no ranking; só a saída é gravada. Substitui participa_do_ranking, que deixa de ser lida e sai num deploy seguinte.
ALTER TABLE gamificacao_aluno ADD COLUMN fora_do_ranking boolean NOT NULL DEFAULT false;
-- Aviso único de que o aluno está no ranking.
ALTER TABLE gamificacao_aluno ADD COLUMN ranking_avisado_em timestamptz;
-- Até 3 ids de exercício escolhidos para os recordes em destaque do perfil, separados por vírgula.
ALTER TABLE aluno ADD COLUMN perfil_recordes varchar(200);
