-- O mesmo membro pode ter duas agendas com o mesmo nome (22/12). Os acessos por dono seguem pelo índice de
-- agenda_pessoal_dono_id_key (consultoria_id, dono_id, id). Sai "quebra" no classificador: o deploy para a API antes.
DROP INDEX ux_agenda_pessoal_nome;
