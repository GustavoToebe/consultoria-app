-- Over, reforma de segurança, PR2 (docs/planos/seguranca-over.md). Número PROVISÓRIO: renumerar no merge. Só aditiva:
-- colunas nulas, sem CHECK (CHECK em tabela que já existe pararia o deploy); os valores são os enums das entidades.
-- Proveniência da resposta: o que ela exigiu para ser lida (os alunos dela já estão em aluno_id e alunos_citados). `permissoes_exigidas`
-- nula = resposta anterior à proveniência. Nenhuma coluna leva texto da conversa.
ALTER TABLE agente_mensagem ADD COLUMN permissoes_exigidas jsonb;
ALTER TABLE agente_mensagem ADD COLUMN sensibilidades jsonb;
ALTER TABLE agente_mensagem ADD COLUMN modo varchar(12);
ALTER TABLE agente_mensagem ADD COLUMN resultado varchar(16);
ALTER TABLE agente_mensagem ADD COLUMN duracao_ms integer;
ALTER TABLE agente_mensagem ADD COLUMN custo_usd numeric(12, 6);
-- Créditos reservados pelo turno e ainda não acertados (nulos = acertados): se o processo morrer no meio, o próximo turno os devolve.
ALTER TABLE agente_mensagem ADD COLUMN reserva_mensal bigint;
ALTER TABLE agente_mensagem ADD COLUMN reserva_avulso bigint;
ALTER TABLE agente_mensagem ADD COLUMN reserva_ciclo date;
-- tipo GERAL ou ALUNO (nulo = conversa anterior); o aluno fixado de uma conversa ALUNO é o aluno_contexto_id que já existe.
ALTER TABLE agente_conversa ADD COLUMN tipo varchar(6);
-- trava de um turno por conversa: ocupada enquanto turno_ate estiver no futuro (vence sozinha se o processo morrer).
ALTER TABLE agente_conversa ADD COLUMN turno_ate timestamptz;
