-- Várias contas por e-mail (09/12, docs/planos/varias-contas-por-email-09-12.md, D1): o mesmo e-mail pode ter uma conta em cada
-- consultoria (aluno numa, treinador noutra). Dentro da mesma consultoria continua um e-mail por conta. usuario.consultoria_id é
-- NOT NULL desde a V001: não há usuário sem consultoria, então o índice não precisa de parte para eles.
-- O e-mail vem primeiro: login, código e "esqueci a senha" procuram por lower(email) em todas as consultorias.
CREATE UNIQUE INDEX ux_usuario_email_consultoria ON usuario (lower(email), consultoria_id);
DROP INDEX ux_usuario_email;

-- Escolha da conta depois da credencial verificada (D4): a senha (ou o código do e-mail) bateu em mais de uma conta e a pessoa
-- escolhe em qual entrar. Tabela global (sem consultoria): o pedido começa antes de saber a consultoria. Só o hash do token, uma
-- linha por conta que bateu, com a versão das credenciais daquele momento (trocar a senha, o e-mail ou desativar invalida a
-- escolha). Vale 5 minutos e abre no máximo uma sessão: ao abrir, todas as linhas do token saem.
CREATE TABLE escolha_de_conta (
    token_hash         character(64) NOT NULL,
    usuario_id         uuid NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    credenciais_versao bigint NOT NULL,
    canal              varchar(10) NOT NULL,
    expira_em          timestamptz NOT NULL,
    criado_em          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_escolha_de_conta PRIMARY KEY (token_hash, usuario_id),
    CONSTRAINT ck_escolha_de_conta_canal CHECK (canal IN ('SENHA', 'CODIGO'))
);
CREATE INDEX ix_escolha_de_conta_usuario ON escolha_de_conta (usuario_id);
CREATE INDEX ix_escolha_de_conta_expira ON escolha_de_conta (expira_em);
