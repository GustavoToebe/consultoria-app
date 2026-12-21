-- V166: busca sem acento nem caixa no nome do aluno (lista de Alunos e de cobranças) e na descrição do lançamento
-- (plano docs/planos/ajustes-e-acabamento-21-12.md, A1 e A2). Repete a coluna gerada da V045 (inscricao.nome_busca): o mesmo
-- cálculo do Buscas.semAcento para as letras do português, também para linhas gravadas fora da API.
ALTER TABLE aluno
    ADD COLUMN nome_busca varchar(120) GENERATED ALWAYS AS (lower(regexp_replace(trim(translate(nome,
        'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
        'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '\s+', ' ', 'g'))) STORED;

ALTER TABLE lancamento_financeiro
    ADD COLUMN descricao_busca varchar(120) GENERATED ALWAYS AS (lower(regexp_replace(trim(translate(descricao,
        'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
        'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '\s+', ' ', 'g'))) STORED;
