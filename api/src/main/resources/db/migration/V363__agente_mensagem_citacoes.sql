-- Over, A2 Citações. Número PROVISÓRIO: renumerar no merge. Só aditiva: coluna nula. Guarda, por resposta, a referência de cada
-- citação ([{fonteId, trechoId}]), nunca o texto da fonte; sem FK: excluir a fonte deixa só o número na mensagem.
ALTER TABLE agente_mensagem ADD COLUMN citacoes jsonb;
