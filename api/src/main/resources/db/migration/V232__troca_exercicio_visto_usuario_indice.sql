-- Índice da FK de quem deu o visto: sem ele, apagar um usuário (ON DELETE CASCADE, V080) varre a tabela inteira.
CREATE INDEX ix_troca_exercicio_visto_usuario ON troca_exercicio_visto (consultoria_id, usuario_id);
