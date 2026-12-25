-- Acompanhamento ao vivo (docs/planos/videos-plano-unico-23-12.md, E2 2A): o último sinal de treino em andamento, uma linha por
-- aluno (o sinal novo substitui o anterior; a linha fica até a anonimização e sai na exportação do aluno). Só o sinal ao vivo do app grava aqui; as cargas continuam só em
-- execucao_serie, e o lote offline nunca abre presença. Número provisório: renumerar no merge.
CREATE TABLE treino_ao_vivo (
    aluno_id        uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL,
    plano_versao_id uuid NOT NULL,
    sessao_uid      uuid NOT NULL,
    data            date NOT NULL,
    exercicio_uid   uuid,
    iniciado_em     timestamptz NOT NULL,
    recebido_em     timestamptz NOT NULL,   -- relógio do servidor: é o "último sinal"
    encerrado       boolean NOT NULL DEFAULT false,
    sequencia       bigint NOT NULL,        -- do aparelho: sinal mais velho que chega depois é ignorado
    CONSTRAINT fk_treino_ao_vivo_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE
);
