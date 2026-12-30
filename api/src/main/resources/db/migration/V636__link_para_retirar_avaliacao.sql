-- Link enviado ao e-mail para retirar a avaliação e/ou as fotos da página sem entrar no app (acesso desativado). Um por aluno (gerar
-- outro troca o hash), gasto na confirmação e apagado com a anonimização. Só o SHA-256 do token fica no banco. Tabela nova, FK no fim.
CREATE TABLE link_de_retirada (
    consultoria_id uuid        NOT NULL,
    aluno_id       uuid        NOT NULL,
    hash           varchar(64) NOT NULL,
    expira_em      timestamptz NOT NULL,
    PRIMARY KEY (consultoria_id, aluno_id),
    CONSTRAINT uq_link_de_retirada_hash UNIQUE (hash)
);

ALTER TABLE link_de_retirada ADD CONSTRAINT fk_link_de_retirada_aluno FOREIGN KEY (consultoria_id, aluno_id)
    REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
