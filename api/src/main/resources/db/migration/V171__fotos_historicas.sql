-- Fotos antigas do aluno (migração de outra plataforma; docs/planos/fotos-antigas-do-aluno-21-12.md). NÚMERO PROVISÓRIO: a
-- coordenadora renumera no merge com a origin/main.
-- Tabela nova, só aditiva (a API anterior nem a enxerga): a foto histórica não tem pasta, anamnese nem pergunta, então não cabe em
-- `atualizacao_foto` sem refazer o ck_foto_destino da V013 (DROP + ADD, que sai `quebra`) e sem cair na limpeza das pendentes (24 h)
-- nem na remoção pelo aluno, que tratam "sem pergunta" como pendente. O objeto no bucket usa a mesma chave `fotos/<id>.jpg` e a
-- mesma fila `foto_remocao`.
-- Dado sensível (LGPD): a anonimização e "Excluir minha conta" apagam as linhas (e enfileiram o objeto); nunca em log.
-- Remover a foto apaga a linha na hora (sem `removida_em`): o limite diário conta só as vivas e a auditoria guarda o evento.
-- `data_da_foto` ≤ hoje (dia de Brasília) é conferida pelo serviço: CHECK com current_date não é imutável.
-- `enviada_por_usuario_id` sem FK de propósito (constraint nova em tabela existente não é aditiva): só rastreia quem enviou.
-- As FKs entram no fim, em um ALTER só, para a migration continuar `compativel`.
CREATE TABLE foto_historica (
    id                     uuid PRIMARY KEY,
    consultoria_id         uuid        NOT NULL,
    aluno_id               uuid        NOT NULL,
    data_da_foto           date        NOT NULL,
    posicao                varchar(20) NOT NULL,
    enviada_por_usuario_id uuid        NOT NULL,
    tamanho                integer     NOT NULL,
    criada_em              timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_foto_historica_posicao CHECK (posicao IN ('FRENTE', 'LADO_ESQUERDO', 'LADO_DIREITO', 'LADO', 'COSTAS', 'LIVRE')),
    CONSTRAINT ck_foto_historica_tamanho CHECK (tamanho > 0)
);

CREATE INDEX ix_foto_historica_aluno ON foto_historica (consultoria_id, aluno_id, data_da_foto);

ALTER TABLE foto_historica
    ADD CONSTRAINT fk_foto_historica_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_foto_historica_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id);
