-- Perguntas da inscrição em destaque (entrega 6 de Interessados CRM v3): até 3 ids de pergunta, separados por vírgula.
-- NÚMERO PROVISÓRIO. Só aditiva: coluna nula; nenhuma versão publicada muda.
ALTER TABLE consultoria ADD COLUMN inscricao_destaques varchar(130);
