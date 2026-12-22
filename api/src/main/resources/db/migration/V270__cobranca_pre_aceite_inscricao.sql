-- Link de pagamento antes do aceite (docs/planos/interessados-crm-v2-21-12.md, Lote 5B, D3). Tabela própria: cobranca_aluno segue
-- exigindo aluno, e nada daqui entra no Financeiro até o aceite criar a contratação. O id é o que vai ao provedor
-- (order_nsu da InfinitePay, externalReference do Asaas). Número provisório: renumerar no merge.
CREATE TABLE inscricao_cobranca (
    id                    uuid PRIMARY KEY,
    consultoria_id        uuid NOT NULL REFERENCES consultoria (id),
    inscricao_id          uuid NOT NULL,
    plano_comercial_id    uuid,
    provedor              varchar(20) NOT NULL CONSTRAINT ck_inscricao_cobranca_provedor CHECK (provedor IN ('INFINITEPAY', 'ASAAS')),
    -- InfinitePay: o próprio id. Asaas: o id da cobrança lá (para cancelar).
    referencia_externa    varchar(120) NOT NULL,
    url_pagamento         varchar(500) NOT NULL,
    slug                  varchar(100),
    valor_centavos        bigint NOT NULL CONSTRAINT ck_inscricao_cobranca_valor CHECK (valor_centavos > 0),
    valor_liquido_centavos bigint CONSTRAINT ck_inscricao_cobranca_liquido CHECK (valor_liquido_centavos >= 0),
    situacao              varchar(16) NOT NULL CONSTRAINT ck_inscricao_cobranca_situacao
        CHECK (situacao IN ('ABERTA', 'PAGA', 'CANCELADA', 'EXPIRADA')),
    -- Nulo = o link não vence.
    valido_ate            timestamptz,
    -- O pagamento confirmado: dia (como cobranca_aluno.pago_em), forma e transação do provedor, copiados para a 1ª cobrança no aceite.
    paga_em               date,
    forma                 varchar(15),
    transacao             varchar(100),
    cobranca_aluno_id     uuid,
    criada_por            uuid,
    criada_em             timestamptz NOT NULL DEFAULT now(),
    atualizada_em         timestamptz NOT NULL DEFAULT now(),
    versao                bigint NOT NULL DEFAULT 0,
    CONSTRAINT ux_inscricao_cobranca_referencia UNIQUE (consultoria_id, provedor, referencia_externa),
    CONSTRAINT fk_inscricao_cobranca_inscricao FOREIGN KEY (consultoria_id, inscricao_id)
        REFERENCES inscricao (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_inscricao_cobranca_plano FOREIGN KEY (consultoria_id, plano_comercial_id)
        REFERENCES plano_comercial (consultoria_id, id) ON DELETE SET NULL (plano_comercial_id),
    CONSTRAINT fk_inscricao_cobranca_aluno FOREIGN KEY (consultoria_id, cobranca_aluno_id)
        REFERENCES cobranca_aluno (consultoria_id, id) ON DELETE SET NULL (cobranca_aluno_id),
    CONSTRAINT fk_inscricao_cobranca_criada_por FOREIGN KEY (consultoria_id, criada_por)
        REFERENCES usuario (consultoria_id, id) ON DELETE SET NULL (criada_por),
    CONSTRAINT ck_inscricao_cobranca_paga CHECK (
        (situacao = 'PAGA') = (paga_em IS NOT NULL AND forma IS NOT NULL AND transacao IS NOT NULL)),
    CONSTRAINT ck_inscricao_cobranca_vinculo CHECK (cobranca_aluno_id IS NULL OR situacao = 'PAGA')
);
CREATE UNIQUE INDEX ux_inscricao_cobranca_aberta ON inscricao_cobranca (consultoria_id, inscricao_id) WHERE situacao = 'ABERTA';
-- Um pagamento por inscrição: o segundo vai para a conferência, nunca vira outra baixa.
CREATE UNIQUE INDEX ux_inscricao_cobranca_paga ON inscricao_cobranca (consultoria_id, inscricao_id) WHERE situacao = 'PAGA';
CREATE INDEX ix_inscricao_cobranca ON inscricao_cobranca (consultoria_id, inscricao_id, criada_em DESC);
CREATE INDEX ix_inscricao_cobranca_aluno ON inscricao_cobranca (consultoria_id, cobranca_aluno_id) WHERE cobranca_aluno_id IS NOT NULL;
-- Uma transação do provedor paga um link só.
CREATE UNIQUE INDEX ux_inscricao_cobranca_transacao ON inscricao_cobranca (consultoria_id, provedor, transacao)
    WHERE transacao IS NOT NULL;

-- PAGO_ONLINE: só o sistema grava, quando o provedor confirma o pagamento do link.
ALTER TABLE inscricao DROP CONSTRAINT inscricao_pagamento_check;
ALTER TABLE inscricao ADD CONSTRAINT inscricao_pagamento_check
    CHECK (pagamento IN ('NAO_CONTROLADO', 'AGUARDANDO', 'CONFIRMADO_MANUAL', 'PAGO_ONLINE')) NOT VALID;
ALTER TABLE inscricao VALIDATE CONSTRAINT inscricao_pagamento_check;

ALTER TABLE inscricao_evento DROP CONSTRAINT inscricao_evento_tipo_check;
ALTER TABLE inscricao_evento ADD CONSTRAINT inscricao_evento_tipo_check
    CHECK (tipo IN ('CRIADA', 'ETAPA', 'RESPONSAVEL', 'PAGAMENTO', 'ENCERRADA', 'REABERTA', 'ACEITA', 'PROPOSTA',
        'MENSAGEM_PREPARADA', 'RETORNO_MARCADO', 'RETORNO_ALTERADO', 'RETORNO_CONCLUIDO', 'RELACIONADA', 'RELACAO_DESFEITA',
        'ORIGEM', 'COBRANCA_ONLINE_GERADA', 'COBRANCA_ONLINE_CANCELADA', 'PAGAMENTO_ONLINE_CONFIRMADO')) NOT VALID;
ALTER TABLE inscricao_evento VALIDATE CONSTRAINT inscricao_evento_tipo_check;
