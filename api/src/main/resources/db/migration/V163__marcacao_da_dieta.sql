-- Marcação de alimentos da dieta: o aluno marca o que comeu, item por item.
-- Um registro por aluno e dia, como a água (V046): o id nasce no aparelho (UUID), o dia inteiro é regravado e o último a
-- chegar vence, pelo horário do aparelho. `marcados` guarda os valores do momento da marcação (os do item ou, com
-- substituto, os do substituto), então republicar a dieta não muda o que já foi marcado; `refeicoes` é o que a dieta
-- pedia naquele dia, para a adesão sair sem reabrir a dieta de então. Dia sem linha é "não marcou", nunca zero.
-- Dado de dieta (LGPD): a equipe lê com a permissão sensível, a anonimização e "Excluir minha conta" apagam as linhas, e o
-- que o aluno comeu nunca vai a log. Recusas (data fora do aceito, id de outro registro) só saem na resposta.
CREATE TABLE marcacao_da_dieta (
    id                      uuid PRIMARY KEY,
    consultoria_id          uuid NOT NULL REFERENCES consultoria (id),
    aluno_id                uuid NOT NULL,
    data                    date NOT NULL,
    marcados                jsonb NOT NULL DEFAULT '[]',
    refeicoes               jsonb NOT NULL DEFAULT '[]',
    alterado_no_aparelho_em timestamptz NOT NULL,
    criado_em               timestamptz NOT NULL DEFAULT now(),
    atualizado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_marcacao_da_dieta_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id),
    CONSTRAINT marcacao_da_dieta_chave_key UNIQUE (aluno_id, data)
);

CREATE INDEX ix_marcacao_da_dieta_aluno_data ON marcacao_da_dieta (consultoria_id, aluno_id, data DESC);

-- "Marcar alimentos da dieta" em Aparência e preferências: uma linha por aluno, só quando ele mexe. Sem linha = ligada.
CREATE TABLE preferencia_de_marcacao (
    aluno_id                uuid PRIMARY KEY,
    consultoria_id          uuid NOT NULL REFERENCES consultoria (id),
    ativa                   boolean NOT NULL,
    alterado_no_aparelho_em timestamptz NOT NULL,
    atualizado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_preferencia_de_marcacao_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id)
);
