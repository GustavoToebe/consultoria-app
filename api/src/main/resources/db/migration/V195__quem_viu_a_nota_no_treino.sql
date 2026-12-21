-- "Notas para ver" do painel do treinador (bloco 14, plano notas-para-ver-21-12): o "visto" do aviso da nota passa a poder ser dado
-- sem abrir o treino (PUT/DELETE .../notas-de-exercicio/avisos/{id}/visto e "marcar todas") e a equipe vê quem deu. Segue a V122:
-- visto_em já é um só por aviso, então o estado vale para a equipe toda; só falta o autor.
-- Aditiva (expand/contract, AGENTS.md "Migration nova"): coluna nula, e por isso sem FK para usuario, que seria constraint nova numa
-- tabela que já existe. Consequência: visto_por aponta para um usuario que pode sumir
-- (apagar a linha); o membro desativado continua em usuario e o nome aparece. Se a linha for apagada, a lista mostra "Vista" sem o
-- nome (a consulta junta por left join e já trata o nulo); o visto em si continua.
ALTER TABLE aviso_nota_no_treino ADD COLUMN visto_por uuid;
