-- Mensagens, T-004 (docs/planos/whatsapp-conversas.md): o pedido das conversas antigas (contatos e histórico) da conexão atual,
-- um por consultoria. A Meta aceita cada pedido uma vez, em até 24 horas: o estado é gravado antes e depois da chamada. Sem dado
-- pessoal (só o id do número e contagens). Só tabela nova. Número provisório.
CREATE TABLE whatsapp_conversas_sincronizacao (
    consultoria_id       uuid PRIMARY KEY,
    phone_number_id      varchar(40) NOT NULL,
    situacao             varchar(10) NOT NULL CONSTRAINT ck_whatsapp_conversas_sincronizacao_situacao
                         CHECK (situacao IN ('PENDENTE', 'PEDIDA', 'TRAZENDO', 'CONCLUIDA', 'RECUSADA', 'FALHOU')),
    progresso            integer NOT NULL DEFAULT 0,
    contatos             integer NOT NULL DEFAULT 0,
    conversas            integer NOT NULL DEFAULT 0,
    -- A fase mais antiga que já começou a chegar (0 = último dia, 1 = até 90 dias, 2 = de 90 a 180).
    fase                 integer NOT NULL DEFAULT 0,
    conectada_em         timestamptz NOT NULL,
    iniciado_em          timestamptz,
    historico_pedido_em  timestamptz,
    atualizado_em        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_conversas_sincronizacao
    ADD CONSTRAINT fk_whatsapp_conversas_sincronizacao_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
