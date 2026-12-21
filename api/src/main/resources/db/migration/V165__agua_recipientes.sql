-- Água do dia configurável (docs/planos/agua-recipientes-18-12.md). Só aditiva, para subir sem queda:
-- 1) `preferencia_de_agua`: uma linha por aluno, só quando ele mexe (recipientes e meta própria). Sem linha = padrão de fábrica
--    ("Copo · 250 ml" e "Garrafa · 500 ml", montado no código), então republicar o padrão nunca exige migration. `recipientes` é
--    uma lista jsonb de até 3 {id, nome, ml}; `meta_ml` nulo = o aluno não definiu meta (a do treinador, na dieta, vale sempre
--    que existir; quem compara é o app). Mesma regra de sincronização da preferência da marcação: o último a chegar vence.
-- 2) `agua_do_dia.registros`: cada marcação do dia ({id, hora, ml}), para o aluno ver a lista de hoje e remover uma. `agua_ml`
--    segue sendo o total do dia (a soma dos registros quando o aparelho os envia). O padrão '[]' é o do aparelho que só manda o total.
-- Dado de dieta (LGPD): a anonimização e "Excluir minha conta" apagam as linhas; o nome do recipiente é texto do aluno e nunca vai a log.
-- As FKs entram no fim, em ALTER, para a migration continuar classificada como compatível com a API anterior. Uma só instrução, porque a segunda FK já pegaria a trava da primeira.
CREATE TABLE preferencia_de_agua (
    aluno_id                uuid PRIMARY KEY,
    consultoria_id          uuid NOT NULL,
    recipientes             jsonb NOT NULL DEFAULT '[]',
    meta_ml                 integer,
    alterado_no_aparelho_em timestamptz NOT NULL,
    atualizado_em           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE preferencia_de_agua
    ADD CONSTRAINT fk_preferencia_de_agua_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_preferencia_de_agua_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id);

ALTER TABLE agua_do_dia ADD COLUMN registros jsonb NOT NULL DEFAULT '[]';
