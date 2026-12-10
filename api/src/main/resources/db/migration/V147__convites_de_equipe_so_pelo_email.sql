-- O link do convite de equipe deixou de voltar para quem convida (só vai ao e-mail convidado, prova de posse do e-mail).
-- Os convites pendentes de antes já tiveram o código mostrado a quem convidou: vencem agora (continuam na lista como
-- vencidos e liberam a vaga); quem convidou gera outro. O convite do sistema (criado_por nulo, da Central) não muda.
UPDATE usuario_convite SET expira_em = now() WHERE criado_por IS NOT NULL AND usado_em IS NULL AND expira_em > now();
