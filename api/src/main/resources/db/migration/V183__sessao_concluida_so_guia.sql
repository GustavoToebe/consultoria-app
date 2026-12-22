-- Treino concluído (21/12, plano treino-concluido-e-compartilhar-21-12, D6): concluir exige pelo menos uma série marcada,
-- menos a sessão só de guia (aquecimento e FS, sem série que peça registro), que conclui sem série. Essa conclusão fica
-- visível para o aluno como concluída, mas não conta como treino com carga (frequência, XP, painel, comunidade): so_guia = true.
-- Só a API grava (no mesmo upsert da conclusão: sessão só-guia sem nenhuma série marcada). Os registros que já existem ficam
-- false e continuam contando; nada é apagado nem alterado. Aditiva: coluna NOT NULL com DEFAULT constante.
ALTER TABLE sessao_concluida ADD COLUMN so_guia boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN sessao_concluida.so_guia IS 'Conclusão de sessão só de guia, sem série marcada: não conta como treino com carga';
