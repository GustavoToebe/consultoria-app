-- Meta de água definida pelo treinador no cadastro do aluno, sem precisar de dieta (docs/planos/agua-meta-do-treinador-21-12.md).
-- Uma linha por aluno, só quando o treinador define; sem linha = sem meta do treinador. Fica separada de `preferencia_de_agua`
-- (essa é do aluno e sincroniza por "o último a chegar vence") e de `aluno` (a versão do cadastro não anda por causa dela).
-- Precedência (decidida no app): água da dieta publicada > esta meta > meta do aluno. Faixa 100 a 20.000 ml conferida na API.
-- Dado de dieta (LGPD): a anonimização e "Excluir minha conta" apagam a linha; o valor nunca vai a log nem à auditoria.
-- `atualizada_por` é só informativa (quem definiu; nula na sessão de suporte) e não leva FK: a auditoria é o registro oficial, e uma FK
-- para `usuario` (tabela quente do login) pegaria trava nela durante o deploy sem queda.
-- Só aditiva, para subir sem queda: tabela nova sem FK; as FKs entram no fim, em uma só instrução de ALTER.
CREATE TABLE meta_de_agua_do_aluno (
    aluno_id       uuid PRIMARY KEY,
    consultoria_id uuid        NOT NULL,
    meta_ml        integer     NOT NULL CONSTRAINT ck_meta_de_agua_faixa CHECK (meta_ml BETWEEN 100 AND 20000),
    atualizada_por uuid,
    atualizada_em  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE meta_de_agua_do_aluno
    ADD CONSTRAINT fk_meta_de_agua_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id),
    ADD CONSTRAINT fk_meta_de_agua_aluno FOREIGN KEY (consultoria_id, aluno_id) REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE;
