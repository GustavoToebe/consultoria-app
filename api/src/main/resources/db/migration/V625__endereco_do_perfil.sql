-- Link com nome do perfil profissional (/t/nome), PR 2 de docs/planos/pagina-do-treinador.md. Cada linha é um nome que um membro já
-- escolheu: o mais recente é o atual e os outros continuam levando a ele. Por isso nenhum é apagado nem passa a outra pessoa,
-- nem quando o perfil é excluído (links e QR já impressos não podem cair em outro profissional).
-- A chave é o nome sem hífens: "bruno-andrade" e "brunoandrade" são o mesmo endereço, de um dono só.
-- Só tabela nova: aditiva (a FK vem no fim). Sem GRANT (ALTER DEFAULT PRIVILEGES).
CREATE TABLE endereco_do_perfil (
    chave          varchar(40) PRIMARY KEY,
    nome           varchar(40) NOT NULL,
    consultoria_id uuid        NOT NULL,
    usuario_id     uuid        NOT NULL,
    escolhido_em   timestamptz NOT NULL,
    CONSTRAINT ck_endereco_do_perfil_nome CHECK (nome ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND chave = replace(nome, '-', ''))
);

CREATE INDEX ix_endereco_do_perfil_dono ON endereco_do_perfil (consultoria_id, usuario_id, escolhido_em DESC);

ALTER TABLE endereco_do_perfil ADD CONSTRAINT fk_endereco_do_perfil_usuario FOREIGN KEY (consultoria_id, usuario_id)
    REFERENCES usuario (consultoria_id, id);
