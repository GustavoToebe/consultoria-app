-- Over, reforma de segurança, PR4 (docs/planos/seguranca-over.md). Número PROVISÓRIO: renumerar no merge. Só aditiva: tabela nova,
-- índice e, no fim, as FKs. Suspensão do assistente: consultoria nula = todas; usuário nulo = a consultoria inteira; `ate` nula =
-- até alguém encerrar. Sem texto livre: nada de dado pessoal aqui.
CREATE TABLE agente_suspensao (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    consultoria_id uuid,
    usuario_id     uuid,
    nivel          varchar(12) NOT NULL,
    motivo         varchar(8) NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    ate            timestamptz,
    CONSTRAINT ck_agente_suspensao_nivel CHECK (nivel IN ('TUDO', 'SO_CONSULTA')),
    CONSTRAINT ck_agente_suspensao_motivo CHECK (motivo IN ('ABUSO', 'OPERACAO')),
    CONSTRAINT ck_agente_suspensao_alvo CHECK (usuario_id IS NULL OR consultoria_id IS NOT NULL)
);
CREATE INDEX ix_agente_suspensao_alvo ON agente_suspensao (consultoria_id, usuario_id);

ALTER TABLE agente_suspensao
    ADD CONSTRAINT fk_agente_suspensao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_agente_suspensao_usuario FOREIGN KEY (consultoria_id, usuario_id)
        REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
