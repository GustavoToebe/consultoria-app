-- Assistente com mais autonomia (docs/planos/assistente-autonomia.md). Número PROVISÓRIO: renumerar no merge. Só aditiva.
-- agente_nome: preenchido quando o evento foi feito pelo assistente, a pedido de usuario_id (só rótulo).
ALTER TABLE auditoria ADD COLUMN agente_nome varchar(30);
-- publicacoes: cartões "Publicar" preparados na resposta. alunos_citados: ids dos alunos que as ferramentas tocaram (anonimização).
ALTER TABLE agente_mensagem ADD COLUMN publicacoes jsonb;
ALTER TABLE agente_mensagem ADD COLUMN alunos_citados jsonb;
