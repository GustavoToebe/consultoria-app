-- Reengajamento automático (05/12): o aluno ativo que sumiu (sem registro de treino há N dias) recebe UM push de volta ao
-- treino por sumiço, numa rotina diária. Desligado por padrão em cada consultoria; o controle é do treinador (sem chave nova
-- de opt-out do aluno). Sem compatibilidade: ainda não há cliente real.

-- 1. Configuração, uma por consultoria (sem linha = desligada, com os padrões abaixo). O texto aceita só os marcadores
--    {primeiro_nome} e {consultoria} (regra conferida na API); até 300 caracteres.
CREATE TABLE reengajamento_configuracao (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL REFERENCES consultoria (id),
    ligado         boolean NOT NULL DEFAULT false,
    dias           integer NOT NULL DEFAULT 7 CONSTRAINT ck_reengajamento_dias CHECK (dias IN (3, 7, 14)),
    texto          text NOT NULL DEFAULT 'Oi, {primeiro_nome}! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na {consultoria} está esperando.'
        CONSTRAINT ck_reengajamento_texto CHECK (char_length(texto) BETWEEN 1 AND 300),
    versao         bigint NOT NULL DEFAULT 0,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    atualizado_em  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_reengajamento_configuracao_consultoria UNIQUE (consultoria_id)
);

-- 2. Um aviso por sumiço: a chave é o último registro do aluno na época do aviso. Só volta a avisar depois de o aluno
--    registrar de novo (o último registro muda) e sumir outra vez. A linha é reservada antes do envio e apagada se o push não
--    chegou a nenhum aparelho (tenta de novo no dia seguinte). Só ids e datas: nada de texto, nome ou token.
CREATE TABLE reengajamento_aviso (
    id              uuid PRIMARY KEY,
    consultoria_id  uuid NOT NULL REFERENCES consultoria (id),
    aluno_id        uuid NOT NULL,
    ultimo_registro date NOT NULL,
    enviado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ux_reengajamento_aviso_sumico UNIQUE (aluno_id, ultimo_registro),
    CONSTRAINT fk_reengajamento_aviso_aluno FOREIGN KEY (consultoria_id, aluno_id)
        REFERENCES aluno (consultoria_id, id) ON DELETE CASCADE
);
-- O único (aluno_id, ultimo_registro) já serve à leitura do painel (por aluno) e ao cascade da FK; sem índice a mais.
