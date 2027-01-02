-- Mensagens, T-006 (docs/planos/whatsapp-conversas.md): o que a fila precisa para mandar uma mensagem de modelo aprovado (o texto
-- já preenchido fica na própria mensagem). As variáveis levam dado pessoal: só cifradas. A linha sai junto com a mensagem
-- (anonimização, exclusão e retenção). Só tabela nova. Número provisório.
CREATE TABLE whatsapp_conversas_modelo (
    mensagem_id         uuid PRIMARY KEY,
    consultoria_id      uuid NOT NULL,
    nome                varchar(512) NOT NULL,
    idioma              varchar(20) NOT NULL,
    variaveis_cifradas  text NOT NULL,
    criado_em           timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_conversas_modelo
    ADD CONSTRAINT fk_whatsapp_conversas_modelo_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_whatsapp_conversas_modelo_mensagem FOREIGN KEY (consultoria_id, mensagem_id)
        REFERENCES whatsapp_mensagem (consultoria_id, id) ON DELETE CASCADE;
