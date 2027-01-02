-- Over, item 98 (docs/planos/over-ajustes-rapidos.md). Número PROVISÓRIO (a V672 está em outra frente): renumerar no merge.
-- Só aditiva: colunas nulas, sem CHECK, FK nem índice, para a API anterior seguir atendendo no deploy.
-- As medidas por mensagem levam só números, o modelo e nomes de ferramenta do servidor: nunca texto, nome ou dado de saúde.
-- O comentário do "Não ajudou" é texto da pessoa: sai com a mensagem (retenção de 90 dias e anonimização do aluno).
ALTER TABLE agente_mensagem ADD COLUMN pedido_id uuid;
ALTER TABLE agente_mensagem ADD COLUMN forca varchar(12);
ALTER TABLE agente_mensagem ADD COLUMN modelo varchar(40);
ALTER TABLE agente_mensagem ADD COLUMN versao_instrucao varchar(8);
ALTER TABLE agente_mensagem ADD COLUMN tokens_entrada integer;
ALTER TABLE agente_mensagem ADD COLUMN tokens_saida integer;
ALTER TABLE agente_mensagem ADD COLUMN tokens_lidos integer;
ALTER TABLE agente_mensagem ADD COLUMN tokens_gravados integer;
ALTER TABLE agente_mensagem ADD COLUMN motivo_parada varchar(40);
ALTER TABLE agente_mensagem ADD COLUMN voltas integer;
ALTER TABLE agente_mensagem ADD COLUMN ferramentas jsonb;
ALTER TABLE agente_mensagem ADD COLUMN ajudou boolean;
ALTER TABLE agente_mensagem ADD COLUMN ajudou_motivo varchar(16);
ALTER TABLE agente_mensagem ADD COLUMN ajudou_comentario varchar(500);
-- O pedido que a pessoa mandou parar (botão Parar); vale só para o turno daquele pedido.
ALTER TABLE agente_conversa ADD COLUMN parar_pedido_id uuid;
-- Só o resultado da proposta (COMO_VEIO, EDITADA, RECUSADA, VENCIDA), sem cópia do plano.
ALTER TABLE agente_proposta_de_plano ADD COLUMN resultado varchar(10);
