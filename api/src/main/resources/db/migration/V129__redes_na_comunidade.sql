-- "Mostrar minhas redes no meu perfil da Comunidade": escolha do próprio aluno em Meus dados. Desligada por padrão (quem já
-- existia fica desligado; sem preenchimento retroativo). A API só manda as redes a outro aluno com a opção ligada.
ALTER TABLE aluno
    ADD COLUMN redes_na_comunidade boolean NOT NULL DEFAULT false;
