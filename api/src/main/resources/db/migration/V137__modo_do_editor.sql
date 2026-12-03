-- Modo do editor de treino (docs/planos/modo-simples-padrao-e-conta.md, P1, P4 e P6; V137 desde o merge, antes provisória V134).
-- Padrão da consultoria: toda consultoria que já existe fica AVANCADO pelo DEFAULT; a nova nasce SIMPLES pelo cadastro
-- (CriacaoDeConta), não pelo banco. Preferência da conta: nula = nunca escolheu (segue o padrão da consultoria); só vale
-- para TREINADOR. Sem backfill.
ALTER TABLE consultoria ADD COLUMN modo_do_editor varchar(10) NOT NULL DEFAULT 'AVANCADO';
ALTER TABLE consultoria ADD CONSTRAINT ck_consultoria_modo_do_editor CHECK (modo_do_editor IN ('SIMPLES', 'AVANCADO'));

ALTER TABLE usuario ADD COLUMN modo_do_editor varchar(10);
ALTER TABLE usuario ADD CONSTRAINT ck_usuario_modo_do_editor
    CHECK (modo_do_editor IS NULL OR modo_do_editor IN ('SIMPLES', 'AVANCADO'));
