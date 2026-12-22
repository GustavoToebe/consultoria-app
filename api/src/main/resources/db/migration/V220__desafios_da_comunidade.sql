-- Desafios da comunidade (passo 4 de docs/planos/registro-e-acompanhamento-21-12.md). NÚMERO PROVISÓRIO: renumerar no merge.
-- Só aditiva (blue-green): tabela nova, índice nela e as FKs num ALTER só, no fim (os participantes vêm na V221).
-- O desafio é um rascunho até publicado_em; depois de publicado, critério (treinos concluídos), datas e prêmio não mudam.
-- encerrado_em = resultado congelado (48 h depois do fim, horário de Brasília). Prêmio é só texto: nada de dinheiro nem cobrança.
-- pod_id nulo = todos os alunos; desafio de um grupo sai junto com o grupo (como os posts dele, nunca vira desafio geral).
--
-- Para desfazer (antes de o app consumir as rotas):
--   DROP TABLE comunidade_desafio_participante; DROP TABLE comunidade_desafio;
--   DELETE FROM flyway_schema_history WHERE version IN ('220', '221');
CREATE TABLE comunidade_desafio (
    id                 uuid          PRIMARY KEY,
    consultoria_id     uuid          NOT NULL,
    titulo             varchar(80)   NOT NULL,
    descricao          varchar(1000),
    premio             varchar(300)  NOT NULL,
    empate             varchar(300)  NOT NULL,
    inicio             date          NOT NULL,
    fim                date          NOT NULL,
    pod_id             uuid,
    criado_em          timestamptz   NOT NULL DEFAULT now(),
    publicado_em       timestamptz,
    publicado_por      uuid,
    cancelado_em       timestamptz,
    encerrado_em       timestamptz,
    premio_entregue_em timestamptz,
    revisao            varchar(500),
    CONSTRAINT comunidade_desafio_consultoria_id_id_key UNIQUE (consultoria_id, id),
    CONSTRAINT ck_comunidade_desafio_periodo CHECK (fim >= inicio)
);

CREATE INDEX ix_comunidade_desafio_pod ON comunidade_desafio (consultoria_id, pod_id) WHERE pod_id IS NOT NULL;

ALTER TABLE comunidade_desafio
    ADD CONSTRAINT fk_comunidade_desafio_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_comunidade_desafio_pod FOREIGN KEY (consultoria_id, pod_id)
        REFERENCES comunidade_pod (consultoria_id, id) ON DELETE CASCADE;
