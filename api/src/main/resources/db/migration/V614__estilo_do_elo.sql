-- Estilo do elo (docs/planos/compartilhar-estilos-e-elos-31-12.md). Só aditiva; sem CHECK, para subir sem queda (o enum confere).
-- A consultoria guarda os desligados, para estilo novo nascer liberado. O aluno guarda a escolha, mesmo com ela desligada.
ALTER TABLE consultoria ADD COLUMN elos_desligados varchar(60) NOT NULL DEFAULT '';
ALTER TABLE gamificacao_aluno ADD COLUMN estilo_do_elo varchar(20) NOT NULL DEFAULT 'LAPIDADO';
