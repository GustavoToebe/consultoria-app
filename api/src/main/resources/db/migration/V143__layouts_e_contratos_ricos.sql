-- Layouts de comunicação (#TAGS#) e Contratos 2.0 (08/12, docs/planos/layouts-e-contratos-08-12.md).
-- Unifica os modelos de mensagem em layout_envio (substituindo inscricao_modelo_mensagem da V045), cria as permissões
-- LAYOUT_LER e LAYOUT_ALTERAR e amplia os limites de texto de contrato_modelo e contrato_aluno sem tocar em contratos emitidos.

-- 1. Permissões nos perfis de equipe (backfill em consultorias existentes + gatilho para novas).
--    O gatilho consultoria_perfis_padrao_layouts roda depois do consultoria_perfis_padrao (ordem alfabética dos nomes),
--    quando os perfis padrão já foram criados.
INSERT INTO public.perfil_permissao (perfil_id, codigo)
SELECT p.id, c.codigo
FROM public.perfil p
CROSS JOIN (VALUES ('LAYOUT_LER'), ('LAYOUT_ALTERAR')) AS c(codigo)
WHERE p.nome = 'Administrador'
ON CONFLICT DO NOTHING;

INSERT INTO public.perfil_permissao (perfil_id, codigo)
SELECT p.id, 'LAYOUT_LER'
FROM public.perfil p
WHERE p.nome IN ('Treinador', 'Recepção', 'Financeiro')
ON CONFLICT DO NOTHING;

CREATE FUNCTION public.criar_permissoes_layouts(cid uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
begin
 insert into public.perfil_permissao (perfil_id, codigo)
 select p.id, c.codigo
 from public.perfil p
 cross join (values ('LAYOUT_LER'), ('LAYOUT_ALTERAR')) as c(codigo)
 where p.consultoria_id = cid and p.nome = 'Administrador'
 on conflict do nothing;

 insert into public.perfil_permissao (perfil_id, codigo)
 select p.id, 'LAYOUT_LER'
 from public.perfil p
 where p.consultoria_id = cid and p.nome in ('Treinador', 'Recepção', 'Financeiro')
 on conflict do nothing;
end; $$;

CREATE FUNCTION public.consultoria_perfis_padrao_layouts() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin perform public.criar_permissoes_layouts(new.id); return new; end; $$;

CREATE TRIGGER consultoria_perfis_padrao_layouts AFTER INSERT ON public.consultoria
    FOR EACH ROW EXECUTE FUNCTION public.consultoria_perfis_padrao_layouts();

-- 2. Biblioteca de layouts de comunicação da consultoria.
CREATE TABLE public.layout_envio (
    id                 uuid PRIMARY KEY,
    consultoria_id     uuid NOT NULL REFERENCES public.consultoria (id) ON DELETE CASCADE,
    nome               varchar(120) NOT NULL CONSTRAINT ck_layout_envio_nome CHECK (btrim(nome) <> ''),
    tipo_layout        varchar(40) NOT NULL CONSTRAINT ck_layout_envio_tipo_layout CHECK (tipo_layout IN (
        'ANIVERSARIO', 'INTERESSADO', 'BOAS_VINDAS_ACESSO', 'ANAMNESE', 'CONTRATO',
        'COBRANCA', 'INADIMPLENCIA', 'AGENDA', 'REENGAJAMENTO', 'SATISFACAO', 'ALUNO_GERAL'
    )),
    tipo_envio         varchar(20) NOT NULL CONSTRAINT ck_layout_envio_tipo_envio CHECK (tipo_envio IN (
        'WHATSAPP', 'WHATSAPP_OFICIAL', 'EMAIL', 'IMPRESSAO'
    )),
    assunto            varchar(200),
    conteudo           text NOT NULL CONSTRAINT ck_layout_envio_conteudo CHECK (char_length(conteudo) <= 50000),
    meta_modelo_nome   varchar(512),
    meta_modelo_idioma varchar(10),
    meta_variaveis     text,
    ativo              boolean NOT NULL DEFAULT true,
    padrao             boolean NOT NULL DEFAULT false,
    versao             bigint NOT NULL DEFAULT 0,
    criado_em          timestamptz NOT NULL DEFAULT now(),
    atualizado_em      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_layout_envio_assunto CHECK (tipo_envio = 'EMAIL' OR assunto IS NULL),
    CONSTRAINT ck_layout_envio_meta CHECK (
        (tipo_envio = 'WHATSAPP_OFICIAL'
            AND meta_modelo_nome IS NOT NULL
            AND meta_modelo_idioma IS NOT NULL
            AND meta_variaveis IS NOT NULL)
        OR (tipo_envio <> 'WHATSAPP_OFICIAL'
            AND meta_modelo_nome IS NULL
            AND meta_modelo_idioma IS NULL
            AND meta_variaveis IS NULL)
    ),
    CONSTRAINT ck_layout_envio_padrao_ativo CHECK (NOT padrao OR ativo)
);

CREATE UNIQUE INDEX ux_layout_envio_consultoria_id ON public.layout_envio (consultoria_id, id);
CREATE UNIQUE INDEX ux_layout_envio_nome ON public.layout_envio (consultoria_id, lower(nome));
CREATE UNIQUE INDEX ux_layout_envio_padrao ON public.layout_envio (consultoria_id, tipo_layout, tipo_envio)
    WHERE padrao = true AND ativo = true;

-- 3. Migração de inscricao_modelo_mensagem -> layout_envio e remoção da estrutura antiga da V045.
--    Nenhuma linha se perde: nome em branco vira 'Modelo de mensagem' e nome que colide (sem diferença de caixa, como o
--    ux_layout_envio_nome) ganha " (2)", " (3)"... O padrão INTERESSADO é escolhido depois, entre as linhas copiadas.
--    Só {primeiro_nome}, {consultoria} e {plano} são convertidos; qualquer outro marcador (ou outra caixa) fica cru no texto.
DO $$
declare
 m record;
 base text;
 n int;
begin
 for m in select * from public.inscricao_modelo_mensagem order by consultoria_id, ordem, criado_em, id loop
   base := coalesce(nullif(btrim(m.nome), ''), 'Modelo de mensagem');
   n := 1;
   loop
     insert into public.layout_envio (
         id, consultoria_id, nome, tipo_layout, tipo_envio, assunto, conteudo, ativo, padrao, versao, criado_em, atualizado_em)
     values (
         m.id, m.consultoria_id, case when n = 1 then base else base || ' (' || n || ')' end, 'INTERESSADO', 'WHATSAPP', null,
         replace(replace(replace(m.texto,
             '{primeiro_nome}', '#PESSOA.PRIMEIRO_NOME#'),
             '{consultoria}', '#CONSULTORIA.NOME#'),
             '{plano}', '#PROPOSTA.PLANO#'),
         true, false, m.versao, m.criado_em, m.atualizado_em)
     on conflict (consultoria_id, lower(nome)) do nothing;
     exit when found;
     n := n + 1;
   end loop;
 end loop;
end $$;

UPDATE public.layout_envio l
SET padrao = true
FROM (
    SELECT DISTINCT ON (m.consultoria_id) m.id
    FROM public.inscricao_modelo_mensagem m
    JOIN public.layout_envio e ON e.id = m.id
    ORDER BY m.consultoria_id, m.ordem, m.criado_em, m.id
) p
WHERE l.id = p.id;

DROP TRIGGER IF EXISTS consultoria_modelos_mensagem_inscricao ON public.consultoria;
DROP FUNCTION IF EXISTS public.consultoria_modelos_mensagem_inscricao();
DROP FUNCTION IF EXISTS public.criar_modelos_mensagem_inscricao(uuid);
DROP TABLE public.inscricao_modelo_mensagem;

-- 4. Seed padrão de fábrica (WHATSAPP, sem emojis 4-byte) para consultorias novas e backfill nas existentes.
CREATE FUNCTION public.criar_layouts_padrao_consultoria(cid uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
declare
 ja_tem_padrao_interessado boolean;
begin
 select exists (
   select 1 from public.layout_envio
   where consultoria_id = cid
     and tipo_layout = 'INTERESSADO'
     and tipo_envio = 'WHATSAPP'
     and padrao = true
     and ativo = true
 ) into ja_tem_padrao_interessado;

 insert into public.layout_envio (id, consultoria_id, nome, tipo_layout, tipo_envio, conteudo, ativo, padrao)
 select gen_random_uuid(), cid, m.nome, m.tipo_layout, 'WHATSAPP', m.conteudo, true, m.padrao
 from (values
   ('Parabéns padrão', 'ANIVERSARIO',
    'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#! Tudo de bom no seu novo ciclo. Conta comigo nos treinos!', true),
   ('Apresentação', 'INTERESSADO',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Aqui é da #CONSULTORIA.NOME#. Recebemos sua inscrição e queremos entender melhor o que você procura. Podemos conversar por aqui?', not ja_tem_padrao_interessado),
   ('Planos', 'INTERESSADO',
    '#PESSOA.PRIMEIRO_NOME#, pelo que você contou, o plano que combina é o #PROPOSTA.PLANO#. Posso explicar como funciona o acompanhamento?', false),
   ('Retomada', 'INTERESSADO',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Passando para saber se você ainda quer começar com a #CONSULTORIA.NOME#. Se tiver qualquer dúvida, é só me chamar.', false),
   ('Boas-vindas', 'INTERESSADO',
    'Que bom ter você com a gente, #PESSOA.PRIMEIRO_NOME#! Nos próximos passos você recebe o acesso ao app da #CONSULTORIA.NOME#.', false),
   ('Boas-vindas e acesso', 'BOAS_VINDAS_ACESSO',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Seu acesso ao app da #CONSULTORIA.NOME# está liberado. Para entrar: abra #LINK.APP#, digite o e-mail #PESSOA.EMAIL# e toque em receber o código. Enviamos um código de 6 dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.', true),
   ('Convite da anamnese', 'ANAMNESE',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Para montar o seu acompanhamento na #CONSULTORIA.NOME#, responda a anamnese por este link: #LINK.ANAMNESE#', true),
   ('Assinatura de contrato', 'CONTRATO',
    'Olá, #PESSOA.PRIMEIRO_NOME#! Segue o link para ler e assinar o contrato (#CONTRATO.TITULO#): #LINK.CONTRATO#', true),
   ('Lembrete de vencimento', 'COBRANCA',
    'Olá, #PESSOA.PRIMEIRO_NOME#. A cobrança de #CONSULTORIA.NOME# no valor de #COBRANCA.VALOR# vence em #COBRANCA.VENCIMENTO#.', true),
   ('Aviso de cobrança em aberto', 'INADIMPLENCIA',
    'Olá, #PESSOA.PRIMEIRO_NOME#. Identificamos a cobrança de #CONSULTORIA.NOME# (#COBRANCA.VALOR#, vencida em #COBRANCA.VENCIMENTO#) em aberto. Se já pagou, desconsidere.', true),
   ('Retorno de avaliação', 'SATISFACAO',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Vi a sua avaliação na #CONSULTORIA.NOME# e queria conversar com você.', true),
   ('Sentimos sua falta', 'REENGAJAMENTO',
    'Oi, #PESSOA.PRIMEIRO_NOME#! Faz alguns dias que não vemos registro seu na #CONSULTORIA.NOME#. Tudo bem por aí? Bora retomar!', true)
 ) as m(nome, tipo_layout, conteudo, padrao)
 on conflict do nothing;
end; $$;

CREATE FUNCTION public.consultoria_layouts_padrao() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin perform public.criar_layouts_padrao_consultoria(new.id); return new; end; $$;

CREATE TRIGGER consultoria_layouts_padrao AFTER INSERT ON public.consultoria
    FOR EACH ROW EXECUTE FUNCTION public.consultoria_layouts_padrao();

SELECT public.criar_layouts_padrao_consultoria(id) FROM public.consultoria;

-- 5. Evolução de contrato_modelo e contrato_aluno (sem alterar contrato_aluno.texto para preservar sha256).
--    CHECKs novos entram NOT VALID e são validados em seguida, sem UPDATE nos dados.
ALTER TABLE public.contrato_modelo DROP CONSTRAINT ck_contrato_modelo_texto;
ALTER TABLE public.contrato_modelo ADD CONSTRAINT ck_contrato_modelo_texto
    CHECK (char_length(texto) BETWEEN 1 AND 100000) NOT VALID;
ALTER TABLE public.contrato_modelo VALIDATE CONSTRAINT ck_contrato_modelo_texto;

ALTER TABLE public.contrato_modelo ADD COLUMN modalidade_sugerida varchar(30);
ALTER TABLE public.contrato_modelo ADD CONSTRAINT ck_contrato_modelo_modalidade_sugerida CHECK (
    modalidade_sugerida IS NULL OR modalidade_sugerida IN ('RECORRENTE', 'PARCELADO_FIXO', 'SALDO_ABERTO', 'AVISTA')
) NOT VALID;
ALTER TABLE public.contrato_modelo VALIDATE CONSTRAINT ck_contrato_modelo_modalidade_sugerida;

ALTER TABLE public.contrato_aluno DROP CONSTRAINT ck_contrato_texto_so_no_modelo;
ALTER TABLE public.contrato_aluno ADD CONSTRAINT ck_contrato_texto_so_no_modelo CHECK (
    (origem = 'MODELO'
        AND ((texto IS NOT NULL AND char_length(texto) BETWEEN 1 AND 200000)
            OR (texto IS NULL AND apagado_em IS NOT NULL)))
    OR (origem = 'PDF' AND texto IS NULL AND modelo_id IS NULL)) NOT VALID;
ALTER TABLE public.contrato_aluno VALIDATE CONSTRAINT ck_contrato_texto_so_no_modelo;
