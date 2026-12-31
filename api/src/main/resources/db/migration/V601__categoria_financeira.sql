-- Financeiro, Movimentações (docs/planos/financeiro-movimentacoes.md): categorias de receita, despesa e retirada. Só tabela nova.
-- Número provisório. "codigo" marca as categorias prontas (a API as cria na primeira leitura, para consultoria nova ou antiga):
-- renomear não quebra o vínculo nem recria. "chave" é o nome sem caixa nem acento.
CREATE TABLE categoria_financeira (
    id             uuid PRIMARY KEY,
    consultoria_id uuid NOT NULL,
    codigo         varchar(20),
    nome           varchar(60) NOT NULL CONSTRAINT ck_categoria_financeira_nome CHECK (btrim(nome) <> ''),
    chave          varchar(120) NOT NULL,
    grupo          varchar(8) NOT NULL CONSTRAINT ck_categoria_financeira_grupo CHECK (grupo IN ('RECEITA', 'DESPESA', 'RETIRADA')),
    arquivada_em   timestamptz,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    versao         bigint NOT NULL DEFAULT 0,
    CONSTRAINT ux_categoria_financeira_tenant UNIQUE (consultoria_id, id),
    CONSTRAINT ux_categoria_financeira_nome UNIQUE (consultoria_id, grupo, chave),
    CONSTRAINT ux_categoria_financeira_codigo UNIQUE (consultoria_id, codigo)
);

ALTER TABLE categoria_financeira
    ADD CONSTRAINT fk_categoria_financeira_consultoria FOREIGN KEY (consultoria_id) REFERENCES consultoria (id);
