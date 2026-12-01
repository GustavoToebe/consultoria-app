-- Execução e fim do treino do aluno (docs/planos/execucao-e-fim-do-treino-30-11.md). Número PROVISÓRIO: renumerar no merge final para o
-- próximo livre. Texto livre do aluno (nome do treino, comentário e nota do exercício) é dado sensível: nunca em log, auditoria nem erro;
-- a anonimização apaga os três.

-- 1. Sessão concluída: nome do treino editado no registro (até 120), início real (a data da sessão continua imutável, D2) e esforço
--    de 0 a 10 (D4). O comentário passa de 300 para 1000 (D3); não há CHECK de tamanho, só o varchar.
ALTER TABLE sessao_concluida
    ADD COLUMN nome      varchar(120),
    ADD COLUMN inicio_em timestamptz,
    ADD COLUMN esforco   smallint CONSTRAINT ck_sessao_concluida_esforco CHECK (esforco BETWEEN 0 AND 10);
ALTER TABLE sessao_concluida ALTER COLUMN comentario TYPE varchar(1000);
-- Alvo da FK composta da mídia da sessão (abaixo).
ALTER TABLE sessao_concluida ADD CONSTRAINT sessao_concluida_consultoria_id_id_key UNIQUE (consultoria_id, id);

-- 2. Nota do aluno num exercício (D5). Um registro por (aluno, versão, exercício do plano, dia); o id nasce no aparelho (reenviar não
--    duplica). texto nulo = nota apagada (a linha fica para o aparelho que ainda não soube). sessao_uid e exercicio_id (biblioteca,
--    sem FK: a troca "só hoje" grava o da alternativa e apagar o exercício da biblioteca não pode travar) servem à "Última vez"
--    e ao marcador do Progresso. Só ACEITO é guardado; recusa só sai na resposta.
--    Sai com a versão e com o aluno (cascade; o aviso do item 8 vai junto pela nota): sessao_uid e exercicio_uid só existem no
--    conteúdo da versão. Nenhum fluxo do app apaga versão de treino (excluir plano ou pasta só arquiva; a anonimização e
--    "Excluir minha conta" apagam só a versão da dieta e limpam o texto da nota, mantendo a linha); quem apaga são a V022, a V024
--    e a V059, e as três já tiram sessao_concluida e execucao_serie (sem cascade, V039 e V001) antes da versão.
CREATE TABLE nota_de_exercicio (
    id                      uuid PRIMARY KEY,
    consultoria_id          uuid NOT NULL REFERENCES consultoria (id),
    aluno_id                uuid NOT NULL,
    plano_versao_id         uuid NOT NULL REFERENCES plano_treino_versao (id) ON DELETE CASCADE,
    sessao_uid              uuid NOT NULL,
    exercicio_uid           uuid NOT NULL,
    exercicio_id            uuid,
    data                    date NOT NULL,
    texto                   varchar(300),
    situacao                varchar(10) NOT NULL DEFAULT 'ACEITO' CHECK (situacao IN ('ACEITO', 'RECUSADO')),
    motivo                  varchar(200),
    alterado_no_aparelho_em timestamptz NOT NULL,
    -- "Visto" que o aluno vê: quando o treinador que pode ler o texto abriu o treino com a nota. Volta a nulo quando o texto muda.
    visto_em                timestamptz,
    criado_em               timestamptz NOT NULL DEFAULT now(),
    atualizado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_nota_de_exercicio_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT nota_de_exercicio_chave_key UNIQUE (aluno_id, plano_versao_id, exercicio_uid, data)
);
-- Leituras por período (aluno e treinador) e "comNota" da sessão.
CREATE INDEX ix_nota_de_exercicio_aluno_data ON nota_de_exercicio (aluno_id, data);
-- "Última nota" por exercício da biblioteca.
CREATE INDEX ix_nota_de_exercicio_aluno_exercicio ON nota_de_exercicio (aluno_id, exercicio_id, data DESC)
    WHERE exercicio_id IS NOT NULL AND texto IS NOT NULL;

-- 3. Mídia da sessão (D6; entidade, service e rotas são da onda 2). Foto nasce OK; vídeo nasce PENDENTE até o servidor conferir o
--    objeto no bucket. O objeto fica no mesmo bucket das fotos; aqui só a chave. Sai com a sessão (cascade) e com o aluno.
CREATE TABLE sessao_midia (
    id                  uuid PRIMARY KEY,
    consultoria_id      uuid NOT NULL REFERENCES consultoria (id),
    aluno_id            uuid NOT NULL,
    sessao_concluida_id uuid NOT NULL,
    tipo                varchar(5) NOT NULL CONSTRAINT ck_sessao_midia_tipo CHECK (tipo IN ('FOTO', 'VIDEO')),
    ordem               smallint NOT NULL,
    tamanho             integer NOT NULL CONSTRAINT ck_sessao_midia_tamanho CHECK (tamanho > 0),
    content_type        varchar(30) NOT NULL,
    duracao_segundos    smallint CONSTRAINT ck_sessao_midia_duracao CHECK (duracao_segundos BETWEEN 1 AND 600),
    situacao            varchar(10) NOT NULL DEFAULT 'PENDENTE' CONSTRAINT ck_sessao_midia_situacao CHECK (situacao IN ('PENDENTE', 'OK')),
    objeto_chave        varchar(200) NOT NULL,
    criado_em           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_sessao_midia_sessao FOREIGN KEY (consultoria_id, sessao_concluida_id)
        REFERENCES sessao_concluida (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_sessao_midia_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE
);
-- Lista da sessão, contagem de "midias" e o cascade da sessão.
CREATE INDEX ix_sessao_midia_sessao ON sessao_midia (consultoria_id, sessao_concluida_id);
CREATE INDEX ix_sessao_midia_aluno ON sessao_midia (consultoria_id, aluno_id);

-- 4. "via Overtraining" na marca (D8): padrão ligado.
ALTER TABLE consultoria ADD COLUMN mostrar_via_overtraining boolean NOT NULL DEFAULT true;

-- 5. Regra de atenção "Nota no treino" (D7): tipo novo sem pergunta e sem limite (os CHECKs ck_regra_atencao_pergunta e
--    ck_regra_atencao_limite só listam os tipos que os pedem, então NOTA_NO_TREINO já sai nulo nos dois; 14 caracteres cabem no
--    varchar(14)). E o tipo novo da fila do push (push_envio.tipo é varchar(20)). O código Java é da onda 2.
ALTER TABLE regra_de_atencao DROP CONSTRAINT ck_regra_atencao_tipo;
ALTER TABLE regra_de_atencao ADD CONSTRAINT ck_regra_atencao_tipo
    CHECK (tipo IN ('NOTA_ABAIXO', 'NOTA_CAIU', 'SIM', 'PESO_MUDOU', 'POUCOS_TREINOS', 'ITEM_MARCADO', 'NOTA_NO_TREINO')) NOT VALID;
ALTER TABLE regra_de_atencao VALIDATE CONSTRAINT ck_regra_atencao_tipo;

ALTER TABLE push_envio DROP CONSTRAINT ck_push_envio_tipo;
ALTER TABLE push_envio ADD CONSTRAINT ck_push_envio_tipo
    CHECK (tipo IN ('COMPROMISSO', 'PLANO_LIBERADO', 'ATUALIZACAO_ATENCAO', 'NOTA_NO_TREINO')) NOT VALID;
ALTER TABLE push_envio VALIDATE CONSTRAINT ck_push_envio_tipo;

-- 6. Corpo do push enquanto o envio está PENDENTE ("Ana escreveu uma nota em Agachamento livre"): nulo no resto; quem grava zera ao enviar,
--    cancelar, falhar ou limpar. Nunca o texto da nota. O app o lê pelo GRANT de tabela que o papel já tem (privilégios padrão).
ALTER TABLE push_envio ADD COLUMN corpo varchar(120);

-- 7. Chave do push por referência: o aviso de nota usa o id do aluno, para o envio juntar os do mesmo aluno e não os de alunos diferentes.
--    Quem não informa fica no valor zero e a regra de antes continua igual (um PENDENTE por consultoria, usuário e tipo). Só conta o PENDENTE
--    não reservado: o que está reservado para envio não bloqueia o aviso novo (antes o aviso era engolido enquanto o outro saía).
ALTER TABLE push_envio ADD COLUMN referencia uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
DROP INDEX ux_push_envio_pendente;
CREATE UNIQUE INDEX ux_push_envio_pendente ON push_envio (consultoria_id, usuario_id, tipo, referencia) WHERE situacao = 'PENDENTE' AND reservado_por IS NULL;

-- 8. O aviso da nota dentro do app (regra "Nota no treino", D7): um por nota que nasceu com texto, só se a regra estava ligada para o aluno.
--    Só ids e datas: nada do texto da nota nem nome. Sai com a nota e com o aluno (cascade); visto_em é gravado junto com o da nota.
ALTER TABLE nota_de_exercicio ADD CONSTRAINT nota_de_exercicio_consultoria_id_id_key UNIQUE (consultoria_id, id);
CREATE TABLE aviso_nota_no_treino (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria (id),
    aluno_id       uuid NOT NULL,
    nota_id        uuid NOT NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    visto_em       timestamptz,
    CONSTRAINT fk_aviso_nota_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT fk_aviso_nota_nota FOREIGN KEY (consultoria_id, nota_id)
        REFERENCES nota_de_exercicio (consultoria_id, id) ON DELETE CASCADE,
    CONSTRAINT ux_aviso_nota_nota UNIQUE (nota_id)
);
CREATE INDEX ix_aviso_nota_aluno ON aviso_nota_no_treino (consultoria_id, aluno_id, criado_em DESC);
