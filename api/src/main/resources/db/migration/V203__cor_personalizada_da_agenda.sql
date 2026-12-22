-- Cor personalizada da agenda pessoal (22/12, pedido do Gustavo): `#RRGGBB` em maiúsculas, ao lado da chave da paleta (V043).
-- Nula = vale a chave de `cor`, e as agendas de hoje não mudam. Coluna nova, e não a CHECK de `cor` alargada, para a migration
-- ser só aditiva (a API antiga segue atendendo durante a troca): com a personalizada, `cor` guarda ARDOSIA, a neutra. Sem CHECK
-- pelo mesmo motivo (validaria sob trava): quem recusa o que não é `#RRGGBB` é o AgendaPessoalService (COR_INVALIDA).
ALTER TABLE agenda_pessoal ADD COLUMN cor_personalizada varchar(7);
