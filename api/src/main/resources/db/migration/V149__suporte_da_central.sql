-- Código de suporte da Central (contrato v1, seção 5.4): a Central pede um código de uso único para um operador entrar
-- numa consultoria; o app guarda só o hash, por 2 minutos, e a troca abre uma sessão de suporte curta, só de leitura.
-- Tabela global (sem @TenantId, como as da integração): é lida pelo filtro JWT antes de saber a consultoria; todo acesso
-- filtra pelo id explícito. Sem limpeza: a auditoria da consultoria aponta para a linha (nome do operador e motivo).
CREATE TABLE suporte_codigo (
    id uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria(id) ON DELETE CASCADE,
    hash_codigo char(64) NOT NULL UNIQUE,
    operador_id varchar(80),
    operador_nome varchar(120) NOT NULL,
    operador_email varchar(254) NOT NULL,
    motivo varchar(500) NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now(),
    expira_em timestamptz NOT NULL,
    usado_em timestamptz,
    encerrado_em timestamptz,
    UNIQUE (consultoria_id, id)
);

-- Autor de evento feito numa sessão de suporte (usuario_id fica nulo: o operador não é usuário da consultoria). FK composta:
-- o evento nunca aponta para o suporte de outra consultoria. Coluna nova e nula em tabela com linhas: NOT VALID não varre.
ALTER TABLE auditoria ADD COLUMN suporte_id uuid;
ALTER TABLE auditoria ADD CONSTRAINT auditoria_suporte_fk FOREIGN KEY (consultoria_id, suporte_id)
    REFERENCES suporte_codigo (consultoria_id, id) NOT VALID;
