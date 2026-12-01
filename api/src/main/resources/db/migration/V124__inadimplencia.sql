-- Inadimplência (30/11; plano docs/planos/inadimplencia.md). Tudo desligado por padrão: com as opções da consultoria desligadas nada
-- muda para o aluno (a regra "pagamento atrasado nunca bloqueia" segue valendo; a pausa automática é opção, escolha da consultoria).

-- 1. Configuração dos lembretes (uma linha por consultoria; sem linha = tudo desligado): aviso ao treinador quando o aluno passa de N
--    dias vencido e pausa automática do acesso depois de N dias de atraso.
ALTER TABLE lembrete_configuracao
    ADD COLUMN atraso_aviso_ligado boolean NOT NULL DEFAULT false,
    ADD COLUMN atraso_aviso_dias integer NOT NULL DEFAULT 3
        CONSTRAINT ck_lembrete_atraso_aviso_dias CHECK (atraso_aviso_dias BETWEEN 1 AND 60),
    ADD COLUMN pausa_automatica_ligada boolean NOT NULL DEFAULT false,
    ADD COLUMN pausa_automatica_dias integer NOT NULL DEFAULT 10
        CONSTRAINT ck_lembrete_pausa_automatica_dias CHECK (pausa_automatica_dias BETWEEN 3 AND 60);

-- 2. Exceção por aluno: "Nunca pausar automaticamente". Só leitura na JPA; quem grava é um update dirigido do AlunoRepository.
ALTER TABLE aluno ADD COLUMN pausa_automatica_nunca boolean NOT NULL DEFAULT false;

-- 3. Ajustes de uma cobrança aberta (mudar o vencimento, dar desconto): guarda o valor e o vencimento de antes da primeira mudança,
--    para a tela mostrar "de R$ X por R$ Y" e a equipe saber o que foi combinado. Nulos = nunca ajustada.
ALTER TABLE cobranca_aluno
    ADD COLUMN valor_original_centavos bigint CONSTRAINT ck_cobranca_valor_original CHECK (valor_original_centavos > 0),
    ADD COLUMN vencimento_original date;

-- 4. Registro permanente de "uma vez por cobrança por marco" (aviso prévio da pausa, pausa aplicada; depois, os marcos do push).
--    Diferente da fila de push, que só impede dois PENDENTES: aqui o marco fica para sempre, então o aviso nunca se repete.
CREATE TABLE aviso_de_atraso (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria (id),
    cobranca_id    uuid NOT NULL,
    aluno_id       uuid NOT NULL,
    marco          varchar(24) NOT NULL CONSTRAINT ck_aviso_de_atraso_marco CHECK (marco ~ '^[A-Z][A-Z0-9_]*$'),
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_aviso_de_atraso_cobranca FOREIGN KEY (consultoria_id, cobranca_id)
        REFERENCES cobranca_aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_aviso_de_atraso_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT ux_aviso_de_atraso_marco UNIQUE (consultoria_id, cobranca_id, marco)
);
CREATE INDEX ix_aviso_de_atraso_aluno ON aviso_de_atraso (consultoria_id, aluno_id);
