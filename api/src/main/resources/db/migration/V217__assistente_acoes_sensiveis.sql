-- Propostas do assistente para ações sensíveis (docs/planos/assistente-acoes-sensiveis.md). Número PROVISÓRIO: renumerar no merge. Só aditiva.
-- Uma por mensagem, do dono (usuario_id), com prazo e uso único. Nunca guarda valor em reais, nome nem texto do modelo. Sem FK para o alvo
-- (cobrança, plano ou aluno): o servidor o relê a cada passo.
CREATE TABLE agente_proposta (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    mensagem_id    uuid NOT NULL,
    usuario_id     uuid NOT NULL,
    aluno_id       uuid NOT NULL,
    acao           varchar(24) NOT NULL,
    alvo_id        uuid NOT NULL,
    -- versão do alvo mostrada na primeira confirmação: a segunda só vale se ela não mudou
    versao_vista   bigint,
    -- novo vencimento ou dia do pagamento, e a forma do pagamento
    data           date,
    forma          varchar(20),
    situacao       varchar(12) NOT NULL DEFAULT 'PROPOSTA',
    expira_em      timestamptz NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_agente_proposta_acao CHECK (acao IN ('COBRANCA_VENCIMENTO', 'COBRANCA_PAGAMENTO', 'TREINO_EXCLUIR', 'DIETA_EXCLUIR',
        'ACESSO_DESATIVAR', 'ACESSO_REATIVAR')),
    CONSTRAINT ck_agente_proposta_situacao CHECK (situacao IN ('PROPOSTA', 'CONFIRMADA', 'LIBERADA', 'EXECUTANDO', 'EXECUTADA', 'FALHOU',
        'RECUSADA')),
    CONSTRAINT ck_agente_proposta_dados CHECK ((data IS NOT NULL) = (acao IN ('COBRANCA_VENCIMENTO', 'COBRANCA_PAGAMENTO'))
        AND (forma IS NOT NULL) = (acao = 'COBRANCA_PAGAMENTO')),
    CONSTRAINT ux_agente_proposta_mensagem UNIQUE (consultoria_id, mensagem_id)
);
ALTER TABLE agente_proposta
    ADD CONSTRAINT fk_agente_proposta_mensagem FOREIGN KEY (consultoria_id, mensagem_id) REFERENCES agente_mensagem (consultoria_id, id)
        ON DELETE CASCADE;
