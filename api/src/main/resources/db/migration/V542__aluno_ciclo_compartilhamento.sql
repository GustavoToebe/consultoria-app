-- Ciclo menstrual, entrega E2: o que o treinador vê (NADA, MOMENTO_E_FASE ou TUDO), quando ela aceitou o texto e o convite dispensado.
-- Nulas e sem CHECK, para a API anterior continuar atendendo; o valor é conferido no serviço. Nível nulo vale TUDO só para quem
-- está ligada com o consentimento 1; em qualquer outro caso, NADA.
ALTER TABLE aluno
    ADD COLUMN ciclo_compartilhamento varchar(20),
    ADD COLUMN ciclo_consentimento_em timestamptz,
    ADD COLUMN ciclo_convite_dispensado_em timestamptz;
