/**
 * O mínimo de SQL que o repositório offline usa. No celular é o expo-sqlite (`bancoExpo.ts`); nos testes, o SQLite
 * do próprio Node: o mesmo SQL roda nos dois, então o teste confere o banco de verdade e não um simulado.
 */
export type ValorSql = string | number | null;

export interface BancoSql {
  executar(sql: string): Promise<void>;
  rodar(sql: string, parametros?: ValorSql[]): Promise<{ alteradas: number }>;
  todos<T>(sql: string, parametros?: ValorSql[]): Promise<T[]>;
  primeiro<T>(sql: string, parametros?: ValorSql[]): Promise<T | null>;
  /** Tudo ou nada. Não aninhar: dentro da transação, usar o banco recebido. */
  transacao<T>(tarefa: (banco: BancoSql) => Promise<T>): Promise<T>;
}

export interface ConexaoSql {
  banco: BancoSql;
  fechar(): Promise<void>;
}

/** Abre e apaga bancos pelo nome (um arquivo por usuário no aparelho). */
export interface FabricaBanco {
  abrir(nome: string): Promise<ConexaoSql>;
  apagar(nome: string): Promise<void>;
}

/** Um banco por usuário: trocar de conta não mistura dados, e sair apaga o arquivo inteiro. */
export const nomeDoBanco = (usuarioId: string) => `treinos-${usuarioId}.db`;

/**
 * 2: tabela `registro_mobilidade` (item de mobilidade marcado, na mesma fila de envio das séries).
 * 3: colunas `etapas`, `referencia_carga` e `referencia_origem` em `registro` (registro por etapa do Cluster e do
 *    Rest-pause, docs/series-etapas.md).
 * 4: tabelas `sessao_concluida` (treino concluído ou reaberto, na mesma fila de envio) e `inicio_do_treino` (instante da
 *    primeira série feita de cada treino; só no aparelho, nunca enviado).
 * 5: tabela `agua_do_dia` (água marcada no dia, na mesma fila de envio; um registro por dia).
 * 6: colunas `nome`, `inicio_em` e `esforco` em `sessao_concluida`; tabelas `nota_de_exercicio` (nota por exercício e dia, na
 *    mesma fila de envio) e `midia_pendente` (fotos e vídeo do treino, fila própria que espera a sessão concluída ser aceita).
 * 7: colunas `placas` e `peso_da_placa_kg` em `registro` (série feita em placas, docs/planos/placas-no-aluno.md).
 * 8: tabela `marcacao_da_dieta` (refeições marcadas no dia, na mesma fila de envio; um registro por dia).
 * 9: `marcacao_da_dieta` refeita sem a coluna `marcados` (marcação por alimento, que a versão 8 chegou a criar antes de virar
 *    por refeição): aparelho que já tinha a tabela antiga a perdia a coluna `refeicoes_marcadas` e a área do aluno quebrava.
 * 10: coluna `registros` em `agua_do_dia` (as marcações do dia em JSON; nula = dia gravado antes delas, docs/planos/agua-recipientes-18-12.md).
 * 11: coluna `carga_extra` em `registro` (composição base + adicional da carga, em JSON; nula = carga simples; docs/planos/registro-e-acompanhamento-21-12.md).
 * 12: coluna `so_guia` em `sessao_concluida` (conclusão só-guia sem série: fora da frequência; nula = conta).
 * 13: coluna `montagem` em `registro` (aparelho, ajustes e anilhas por lado, em JSON; nula = sem aparelho; mesmo plano, passo 2).
 * 14: tabela `registro_cardio` (registro do cardio, na mesma fila de envio; sem batimento nem calorias, D15).
 */
export const VERSAO_ESQUEMA = 14;

/**
 * Esquema local. `kv` guarda documentos que só são lidos inteiros (pacote do plano, dieta);
 * `registro` é a fila de envio, com a mesma chave única do servidor (versão, série, dia);
 * `registro_mobilidade` é a mesma fila para a mobilidade (versão, item, dia), em tabela própria;
 * `sessao_concluida` é a mesma fila para o treino concluído (versão, sessão, dia); `agua_do_dia`, para a água (dia); `marcacao_da_dieta`, para a marcação da dieta (dia);
 * `registro_cardio`, para o cardio (versão, série, dia; o avulso só pelo `id`);
 * `inicio_do_treino` não é fila.
 * Tudo é `create ... if not exists`: subir a versão do esquema é só acrescentar o que falta (banco antigo ganha a
 * tabela nova na próxima abertura, sem perder o que já tinha).
 */
const ESQUEMA = `
  create table if not exists kv (
    chave text primary key,
    valor text not null
  );
  create table if not exists registro (
    id text primary key,
    plano_versao_id text not null,
    sessao_uid text not null,
    exercicio_uid text not null,
    serie_uid text not null,
    exercicio_id text,
    trabalho integer not null,
    data text not null,
    carga real,
    repeticoes integer,
    concluida integer not null,
    observacao text,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text,
    etapas text,
    referencia_carga real,
    referencia_origem text,
    placas integer,
    peso_da_placa_kg real,
    carga_extra text,
    montagem text,
    unique (plano_versao_id, serie_uid, data)
  );
  create index if not exists ix_registro_situacao on registro (situacao, alterado_em);
  create table if not exists registro_mobilidade (
    id text primary key,
    plano_versao_id text not null,
    secao_uid text not null,
    item_uid text not null,
    data text not null,
    feito integer not null,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text,
    unique (plano_versao_id, item_uid, data)
  );
  create index if not exists ix_registro_mobilidade_situacao on registro_mobilidade (situacao, alterado_em);
  create table if not exists sessao_concluida (
    id text primary key,
    plano_versao_id text not null,
    sessao_uid text not null,
    data text not null,
    concluida integer not null,
    resultado text check (resultado is null or resultado in ('COMPLETA', 'PARCIAL')),
    duracao_segundos integer,
    comentario text,
    nome text,
    inicio_em text,
    esforco integer,
    so_guia integer,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text,
    unique (plano_versao_id, sessao_uid, data)
  );
  create index if not exists ix_sessao_concluida_situacao on sessao_concluida (situacao, alterado_em);
  create table if not exists nota_de_exercicio (
    id text primary key,
    plano_versao_id text not null,
    sessao_uid text not null,
    exercicio_uid text not null,
    exercicio_id text,
    data text not null,
    texto text,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text,
    unique (plano_versao_id, exercicio_uid, data)
  );
  create index if not exists ix_nota_de_exercicio_situacao on nota_de_exercicio (situacao, alterado_em);
  create table if not exists midia_pendente (
    id text primary key,
    sessao_concluida_id text not null,
    tipo text not null check (tipo in ('FOTO', 'VIDEO')),
    uri_local text not null,
    tamanho integer not null,
    duracao_segundos integer,
    estado text not null check (estado in ('aguardando', 'enviando', 'enviada', 'falhou')),
    tentativas integer not null,
    proxima_tentativa_em text,
    motivo text,
    criada_em text not null
  );
  create index if not exists ix_midia_pendente_estado on midia_pendente (estado, criada_em);
  create table if not exists agua_do_dia (
    id text primary key,
    data text not null unique,
    agua_ml integer not null,
    registros text,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text
  );
  create index if not exists ix_agua_do_dia_situacao on agua_do_dia (situacao, alterado_em);
  create table if not exists marcacao_da_dieta (
    id text primary key,
    data text not null unique,
    refeicoes_marcadas text not null,
    refeicoes text not null,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text
  );
  create index if not exists ix_marcacao_da_dieta_situacao on marcacao_da_dieta (situacao, alterado_em);
  create table if not exists registro_cardio (
    id text primary key,
    data text not null,
    tipo text not null,
    plano_versao_id text,
    sessao_uid text,
    exercicio_uid text,
    serie_uid text,
    exercicio_id text,
    duracao_seg integer not null,
    distancia_m integer,
    inclinacao real,
    nivel real,
    andares integer,
    esforco integer,
    removido integer not null,
    alterado_em text not null,
    situacao text not null check (situacao in ('LOCAL', 'ENVIADO', 'FALHOU')),
    motivo text
  );
  create unique index if not exists ux_registro_cardio_serie on registro_cardio (plano_versao_id, serie_uid, data) where serie_uid is not null;
  create index if not exists ix_registro_cardio_situacao on registro_cardio (situacao, alterado_em);
  create table if not exists inicio_do_treino (
    chave text primary key,
    data text not null,
    iniciado_em text not null
  );
  create table if not exists carga_trabalho (
    exercicio_uid text not null,
    data text not null,
    carga real not null,
    primary key (exercicio_uid, data)
  );
`;

/** Colunas que entraram depois da criação da tabela: banco antigo as ganha por `alter table`, sem perder linhas. */
const COLUNAS_NOVAS: readonly { tabela: string; coluna: string; tipo: string }[] = [
  { tabela: 'registro', coluna: 'etapas', tipo: 'text' },
  { tabela: 'registro', coluna: 'referencia_carga', tipo: 'real' },
  { tabela: 'registro', coluna: 'referencia_origem', tipo: 'text' },
  { tabela: 'registro', coluna: 'placas', tipo: 'integer' },
  { tabela: 'registro', coluna: 'peso_da_placa_kg', tipo: 'real' },
  { tabela: 'registro', coluna: 'carga_extra', tipo: 'text' },
  { tabela: 'registro', coluna: 'montagem', tipo: 'text' },
  { tabela: 'sessao_concluida', coluna: 'nome', tipo: 'text' },
  { tabela: 'sessao_concluida', coluna: 'inicio_em', tipo: 'text' },
  { tabela: 'sessao_concluida', coluna: 'esforco', tipo: 'integer' },
  { tabela: 'sessao_concluida', coluna: 'so_guia', tipo: 'integer' },
  { tabela: 'agua_do_dia', coluna: 'registros', tipo: 'text' },
];

/**
 * Cria o esquema na primeira abertura e acrescenta o que falta num banco antigo (marcado no `user_version` do SQLite).
 * `create ... if not exists` não muda uma tabela que já existe: coluna nova entra por `alter table`, conferida antes.
 */
export async function prepararEsquema(banco: BancoSql): Promise<void> {
  const linha = await banco.primeiro<{ user_version: number }>('pragma user_version');
  if ((linha?.user_version ?? 0) >= VERSAO_ESQUEMA) return;
  await banco.transacao(async (t) => {
    // A marcação por alimento nunca foi usada em produção e não tem como virar por refeição: a tabela antiga sai e nasce a nova.
    const marcacao = await t.todos<{ name: string }>('pragma table_info(marcacao_da_dieta)');
    if (marcacao.length > 0 && !marcacao.some((c) => c.name === 'refeicoes_marcadas')) await t.executar('drop table marcacao_da_dieta');
    await t.executar(ESQUEMA);
    for (const { tabela, coluna, tipo } of COLUNAS_NOVAS) {
      const existentes = await t.todos<{ name: string }>(`pragma table_info(${tabela})`);
      if (!existentes.some((c) => c.name === coluna)) await t.executar(`alter table ${tabela} add column ${coluna} ${tipo}`);
    }
    await t.executar(`pragma user_version = ${VERSAO_ESQUEMA}`);
  });
}
