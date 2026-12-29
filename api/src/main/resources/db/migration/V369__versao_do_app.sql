-- Última versão do app por usuário e tipo de aparelho (docs/planos/versao-do-app-e-bloqueio-de-apk.md). Sem modelo de aparelho, IP
-- ou outro dado pessoal. `versao` nula = app antigo, que ainda não manda a versão. `avisado_em` = push "Atualize o app" já enviado.
CREATE TABLE versao_do_app (
    consultoria_id uuid        NOT NULL,
    usuario_id     uuid        NOT NULL,
    tipo           varchar(12) NOT NULL,
    versao         varchar(20),
    runtime        varchar(64),
    visto_em       timestamptz NOT NULL DEFAULT now(),
    avisado_em     timestamptz,
    CONSTRAINT pk_versao_do_app PRIMARY KEY (consultoria_id, usuario_id, tipo),
    CONSTRAINT ck_versao_do_app_tipo CHECK (tipo IN ('WEB', 'ANDROID', 'IOS', 'COMPUTADOR'))
);

ALTER TABLE versao_do_app ADD CONSTRAINT fk_versao_do_app_usuario FOREIGN KEY (consultoria_id, usuario_id)
    REFERENCES usuario (consultoria_id, id) ON DELETE CASCADE;
