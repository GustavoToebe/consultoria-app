-- Onboarding rápido do aluno (docs/planos/onboarding-otp-anamnese-04-12.md): plano interno fora da inscrição, link da inscrição sem a
-- pergunta do plano, aluno sem senha (login por código de 6 dígitos no e-mail) e link público de uso único da anamnese.

-- Frente 1: plano comercial escondível da inscrição e link de inscrição sem a pergunta "Qual plano combinou?".
ALTER TABLE plano_comercial ADD COLUMN mostrar_na_inscricao boolean NOT NULL DEFAULT true;
ALTER TABLE questionario ADD COLUMN perguntar_plano boolean NOT NULL DEFAULT true;

-- Frente 2: conta de ALUNO pode nascer sem senha (entra por código); TREINADOR continua exigindo senha.
ALTER TABLE usuario ALTER COLUMN senha_hash DROP NOT NULL;
ALTER TABLE usuario ADD CONSTRAINT ck_usuario_treinador_com_senha CHECK (papel <> 'TREINADOR' OR senha_hash IS NOT NULL) NOT VALID;
ALTER TABLE usuario VALIDATE CONSTRAINT ck_usuario_treinador_com_senha;

-- Código de 6 dígitos enviado ao e-mail do aluno. Tabela global (o login começa antes de saber a consultoria), só o hash do código.
-- Um código ativo por usuário e finalidade: pedir outro substitui o anterior e zera as tentativas. Código de uma finalidade não vale
-- para outra (o de login não exclui a conta).
CREATE TABLE codigo_login_email (
    id          uuid PRIMARY KEY,
    usuario_id  uuid NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    finalidade  varchar(20) NOT NULL,
    codigo_hash character(64) NOT NULL,
    tentativas  smallint NOT NULL DEFAULT 0,
    expira_em   timestamptz NOT NULL,
    criado_em   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_codigo_login_email_finalidade CHECK (finalidade IN ('LOGIN', 'EXCLUIR_CONTA', 'CRIAR_SENHA'))
);
CREATE UNIQUE INDEX ux_codigo_login_email_usuario ON codigo_login_email (usuario_id, finalidade);

-- Frente 3: link público de uso único da anamnese (só o hash; o código vai no fragmento da URL e morre ao enviar, dispensar ou anonimizar).
ALTER TABLE anamnese ADD COLUMN codigo_publico_hash character(64);
CREATE UNIQUE INDEX ux_anamnese_codigo_publico_hash ON anamnese (codigo_publico_hash) WHERE codigo_publico_hash IS NOT NULL;
ALTER TABLE anamnese ADD CONSTRAINT ck_anamnese_codigo_so_pendente CHECK (codigo_publico_hash IS NULL OR situacao = 'PENDENTE') NOT VALID;
ALTER TABLE anamnese VALIDATE CONSTRAINT ck_anamnese_codigo_so_pendente;
