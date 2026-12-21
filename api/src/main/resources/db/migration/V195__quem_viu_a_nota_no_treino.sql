-- "Notas para ver" do painel do treinador (bloco 14, plano notas-para-ver-21-12): o "visto" do aviso da nota passa a poder ser dado
-- sem abrir o treino (PUT/DELETE .../notas-de-exercicio/avisos/{id}/visto e "marcar todas") e a equipe vê quem deu. Segue a V122:
-- visto_em já é um só por aviso, então o estado vale para a equipe toda; só falta o autor.
-- Aditiva: coluna nula, sem FK (como troca_exercicio_visto, V080): se o usuário sair da equipe o nome some e o "visto" continua.
ALTER TABLE aviso_nota_no_treino ADD COLUMN visto_por uuid;
