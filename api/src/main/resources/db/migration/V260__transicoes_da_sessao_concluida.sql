-- Apuração dos desafios (passo 1A de docs/planos/videos-plano-unico-23-12.md): quando o treino passou a contar (ou deixou de contar)
-- para o servidor. sessao_concluida guarda só o estado atual e a hora da última gravação; o placar precisa do estado no corte.
-- Uma linha por mudança de "treino concluído" (aceita, concluída e não só de guia); reenvio e edição de nota não criam linha.
-- A ordem é a do id (o upsert trava a linha da sessão). Só a API grava.
--
-- Registros anteriores: o instante da conclusão não existe. Entra a hora da última gravação com em_exato = false, que só prova
-- "concluído até aqui"; nada é inventado. O LOCK espera quem está gravando e faz o deploy parar a API antes (quebra), para a
-- API anterior não gravar conclusão sem transição depois da cópia.
--
-- Para desfazer:
--   DROP TABLE sessao_concluida_transicao; DELETE FROM flyway_schema_history WHERE version = '260';
LOCK TABLE sessao_concluida IN SHARE MODE;

CREATE TABLE sessao_concluida_transicao (
    id                  bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consultoria_id      uuid        NOT NULL,
    sessao_concluida_id uuid        NOT NULL,
    treino_concluido    boolean     NOT NULL,
    em                  timestamptz NOT NULL,
    em_exato            boolean     NOT NULL DEFAULT true
);

CREATE INDEX ix_sessao_concluida_transicao_sessao ON sessao_concluida_transicao (consultoria_id, sessao_concluida_id, id);

ALTER TABLE sessao_concluida_transicao
    ADD CONSTRAINT fk_sessao_concluida_transicao FOREIGN KEY (consultoria_id, sessao_concluida_id)
        REFERENCES sessao_concluida (consultoria_id, id) ON DELETE CASCADE;

INSERT INTO sessao_concluida_transicao (consultoria_id, sessao_concluida_id, treino_concluido, em, em_exato)
SELECT consultoria_id, id, true, atualizado_em, false
  FROM sessao_concluida
 WHERE situacao = 'ACEITO' AND concluida AND NOT so_guia;
