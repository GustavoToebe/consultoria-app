-- Trava "vê e edita só os próprios alunos" no perfil de acesso (R1128-C38, plano docs/planos/permissoes-da-equipe-01-12.md).
-- Ligada, o membro só alcança alunos cujo responsável (aluno.responsavel_id) é ele; a API confere a cada requisição, lendo o
-- perfil do banco. O Administrador (acesso total) nunca tem a trava: o CHECK garante isso no banco.
ALTER TABLE perfil ADD COLUMN so_proprios_alunos boolean NOT NULL DEFAULT false;
ALTER TABLE perfil ADD CONSTRAINT ck_perfil_so_proprios_sem_acesso_total CHECK (NOT (acesso_total AND so_proprios_alunos));
