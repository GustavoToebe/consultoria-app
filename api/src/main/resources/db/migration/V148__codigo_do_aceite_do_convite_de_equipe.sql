-- O link do convite de equipe volta para quem convida (copiar, compartilhar), e aceitar passa a pedir o código de 6 dígitos que
-- vai ao e-mail convidado na hora do aceite (prova de posse do e-mail). Só o hash do código fica aqui, um por convite: pedir outro
-- troca o anterior, errar soma tentativas e o aceite limpa tudo. enviado_em segura o reenvio. O convite do sistema (Central) não usa.
ALTER TABLE usuario_convite
    ADD COLUMN codigo_aceite_hash character(64),
    ADD COLUMN codigo_aceite_expira_em timestamp with time zone,
    ADD COLUMN codigo_aceite_tentativas integer NOT NULL DEFAULT 0,
    ADD COLUMN codigo_aceite_enviado_em timestamp with time zone,
    ADD CONSTRAINT ck_usuario_convite_codigo_aceite_tentativas CHECK (codigo_aceite_tentativas >= 0);
