-- Ciclo E4: quando ela escolheu o que o treinador vê (a autorização é o nível, com data). Só a aluna lê.
-- Aditiva e sem preenchimento: quem ligou antes fica sem data até escolher de novo.
ALTER TABLE aluno ADD COLUMN ciclo_compartilhamento_em timestamptz;
