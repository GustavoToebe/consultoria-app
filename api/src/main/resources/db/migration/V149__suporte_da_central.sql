-- Código de suporte da Central (contrato v1, seção 5.4): a Central pede um código de uso único para um operador entrar
-- numa consultoria; o app guarda só o hash, por 2 minutos, e a troca abre uma sessão de suporte curta, com o acesso do
-- Administrador, em nome do usuário técnico "Suporte da Central" da consultoria (abaixo).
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

-- Sessão de suporte em que o evento aconteceu (usuario_id é o usuário técnico). FK composta: o evento nunca aponta para o
-- suporte de outra consultoria. Coluna nova e nula em tabela com linhas: NOT VALID não varre.
ALTER TABLE auditoria ADD COLUMN suporte_id uuid;
ALTER TABLE auditoria ADD CONSTRAINT auditoria_suporte_fk FOREIGN KEY (consultoria_id, suporte_id)
    REFERENCES suporte_codigo (consultoria_id, id) NOT VALID;

-- Usuário técnico "Suporte da Central": no máximo um por consultoria (índice parcial), criado na primeira troca de código.
-- É o autor das ações feitas em suporte (as FKs para usuario pedem um usuário). Nunca tem senha (o CHECK impede): não entra
-- por login, OTP nem redefinição; as consultas de equipe, limite e listas o deixam de fora pela coluna.
-- DEFAULT constante: o Postgres não reescreve a tabela.
ALTER TABLE usuario ADD COLUMN tecnico boolean NOT NULL DEFAULT false;
ALTER TABLE usuario DROP CONSTRAINT ck_usuario_treinador_com_senha;
ALTER TABLE usuario ADD CONSTRAINT ck_usuario_treinador_com_senha CHECK (papel <> 'TREINADOR' OR senha_hash IS NOT NULL OR tecnico) NOT VALID;
ALTER TABLE usuario VALIDATE CONSTRAINT ck_usuario_treinador_com_senha;
ALTER TABLE usuario ADD CONSTRAINT ck_usuario_tecnico CHECK (NOT tecnico OR (papel = 'TREINADOR' AND senha_hash IS NULL)) NOT VALID;
ALTER TABLE usuario VALIDATE CONSTRAINT ck_usuario_tecnico;
CREATE UNIQUE INDEX ux_usuario_tecnico ON usuario (consultoria_id) WHERE tecnico;

-- Lado que referencia da FK composta da auditoria (a retenção de suporte_codigo procura eventos que ainda citam a sessão).
CREATE INDEX ix_auditoria_suporte ON auditoria (consultoria_id, suporte_id) WHERE suporte_id IS NOT NULL;
