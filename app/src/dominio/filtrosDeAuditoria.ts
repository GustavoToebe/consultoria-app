import {
  ehId, lista, periodoDoEndereco, periodoParaEndereco, SEM_PERIODO, temPeriodo, textoDoPeriodo, type Parametro, type Periodo,
} from './filtrosComuns';
import { ACOES_DE_LOGIN, acoesCombinadas, type AtalhoDeAuditoria } from './categoriasDeAuditoria';

/**
 * Filtros da Auditoria (`docs/planos/filtros-nas-listas.md`, D9 e lote 2): pessoas (várias, e "Sistema" para os eventos
 * sem autor), ações (várias) e período, no endereço (`?usuarioId=<id>,sistema&acao=A,B&de=&ate=`); para a API cada
 * pessoa e cada ação vira um parâmetro repetido. A ação só vale se estiver no catálogo do app (`ACOES_AUDITORIA`); o resto
 * do endereço é ignorado. O atalho de cima da tabela (`?atalho=`, fora do painel e do "Limpar filtros") é de
 * `categoriasDeAuditoria` e combina com estes por interseção (`pedidoComAtalho`). Funções puras.
 */
export const SISTEMA = 'sistema';

export interface FiltrosDeAuditoria {
  /** Ids de quem fez e/ou `SISTEMA`; vazio = todas as pessoas. */
  pessoas: string[];
  /** Códigos das ações; vazio = todas. */
  acoes: string[];
  periodo: Periodo;
}

export type ChaveDoFiltro = 'pessoa' | 'acao' | 'periodo';

export const SEM_FILTROS: FiltrosDeAuditoria = { pessoas: [], acoes: [], periodo: SEM_PERIODO };

export const CHAVES_DO_ENDERECO = ['usuarioId', 'acao', 'de', 'ate'] as const;

export interface ParametrosDoEndereco {
  usuarioId?: Parametro;
  acao?: Parametro;
  de?: Parametro;
  ate?: Parametro;
}

export function lerDoEndereco(q: ParametrosDoEndereco, acoes: Readonly<Record<string, string>>): FiltrosDeAuditoria {
  const pessoas = lista(q.usuarioId).map((v) => (v.toLowerCase() === SISTEMA ? SISTEMA : v)).filter((v) => v === SISTEMA || ehId(v));
  const codigos = lista(q.acao).map((v) => v.toUpperCase()).filter((v) => !!acoes[v]);
  return { pessoas: [...new Set(pessoas)], acoes: [...new Set(codigos)], periodo: periodoDoEndereco(q.de, q.ate) };
}

export function paraEndereco(f: FiltrosDeAuditoria): Record<string, string> {
  return {
    ...(f.pessoas.length ? { usuarioId: f.pessoas.join(',') } : {}),
    ...(f.acoes.length ? { acao: f.acoes.join(',') } : {}),
    ...periodoParaEndereco(f.periodo),
  };
}

/** O filtro de `listarAuditoria` (sem a página). */
export function pedidoDaApi(f: FiltrosDeAuditoria): { de?: string; ate?: string; usuarioId?: string[]; acao?: string[] } {
  return {
    ...(f.periodo.de ? { de: f.periodo.de } : {}),
    ...(f.periodo.ate ? { ate: f.periodo.ate } : {}),
    ...(f.pessoas.length ? { usuarioId: [...f.pessoas] } : {}),
    ...(f.acoes.length ? { acao: [...f.acoes] } : {}),
  };
}

/**
 * O filtro de `listarAuditoria` com o atalho de cima da tabela; pessoa e período não mudam.
 * - "Sem logins" sem filtro "Ação": `acaoExceto` com os logins (a API exclui; a lista do catálogo inteiro passaria do teto
 *   da `acao` e do tamanho de endereço). Com o filtro "Ação": os logins saem da lista localmente e vai só a `acao`.
 * - Categorias: a `acao` é a interseção do filtro "Ação" com os códigos da categoria (`acoesCombinadas`; todas ≤ 150, o
 *   teto da `acao` neste endpoint, conferido em `categoriasDeAuditoria.test.ts`).
 * `'NENHUMA'` = os dois não têm ação em comum, e a tela não pergunta à API.
 */
export function pedidoComAtalho(f: FiltrosDeAuditoria, atalho: AtalhoDeAuditoria, catalogo: Readonly<Record<string, string>>) {
  if (atalho === 'SEM_LOGINS' && !f.acoes.length) return { ...pedidoDaApi(f), acaoExceto: [...ACOES_DE_LOGIN] };
  const combinadas = acoesCombinadas(f.acoes, atalho, catalogo);
  if (combinadas === 'NENHUMA') return 'NENHUMA' as const;
  return pedidoDaApi({ ...f, acoes: combinadas.acoes });
}

export interface ChipDeFiltro { chave: ChaveDoFiltro; texto: string }

export function chipsDosFiltros(f: FiltrosDeAuditoria, nomeDe: (id: string) => string | null, acoes: Readonly<Record<string, string>>): ChipDeFiltro[] {
  const pessoa = (id: string) => (id === SISTEMA ? 'Sistema' : nomeDe(id) ?? 'Outra pessoa');
  return [
    ...(f.pessoas.length ? [{ chave: 'pessoa' as const, texto: `Pessoa: ${f.pessoas.map(pessoa).join(', ')}` }] : []),
    ...(f.acoes.length ? [{ chave: 'acao' as const, texto: `Ação: ${f.acoes.map((a) => acoes[a] ?? 'Ação registrada').join(', ')}` }] : []),
    ...(temPeriodo(f.periodo) ? [{ chave: 'periodo' as const, texto: `Período: ${textoDoPeriodo(f.periodo)}` }] : []),
  ];
}

export function semOFiltro(f: FiltrosDeAuditoria, chave: ChaveDoFiltro): FiltrosDeAuditoria {
  if (chave === 'pessoa') return { ...f, pessoas: [] };
  if (chave === 'acao') return { ...f, acoes: [] };
  return { ...f, periodo: SEM_PERIODO };
}

/** Teto da busca livre (`busca` de `GET /auditoria`; a API recusa acima disso com 400 `FILTRO_INVALIDO`). */
export const TAMANHO_MAXIMO_DA_BUSCA = 100;

export interface VazioDaAuditoria { titulo: string; texto: string; acao: 'LIMPAR_BUSCA' | 'LIMPAR_FILTROS' | 'VER_TUDO' | null }

/**
 * O que a lista sem eventos diz e a saída que oferece, na ordem do que mais provavelmente esvaziou a lista: a busca
 * (a última coisa digitada; o "Limpar filtros" da barra continua à vista ao lado dos chips), os filtros do painel, o atalho.
 * Sem nada disso, é a consultoria que ainda não tem evento. `atalho` = o rótulo do atalho em vigor, `null` em "Tudo".
 */
export function semEventos({ termo, comFiltros, atalho }: { termo: string; comFiltros: boolean; atalho: string | null }): VazioDaAuditoria {
  if (termo) {
    return { titulo: 'Nenhum evento encontrado', texto: `Nada com “${termo}”${comFiltros || atalho ? ' nestes filtros' : ''}. Confira a escrita ou limpe a busca.`, acao: 'LIMPAR_BUSCA' };
  }
  if (comFiltros) {
    return {
      titulo: 'Sem eventos neste filtro',
      texto: atalho ? `Nenhum evento em “${atalho}” com estes filtros. Tente outro atalho, período, pessoa ou ação.` : 'Tente outro período, pessoa ou ação.',
      acao: 'LIMPAR_FILTROS',
    };
  }
  if (atalho) return { titulo: 'Sem eventos neste filtro', texto: `Nenhum evento em “${atalho}” no último ano. Escolha outro atalho.`, acao: 'VER_TUDO' };
  return { titulo: 'Nenhum evento ainda', texto: 'As ações feitas na consultoria aparecem aqui e ficam guardadas por um ano.', acao: null };
}

/** As pessoas da equipe (por nome) e "Sistema" por último. */
export function opcoesDePessoa(membros: readonly { id: string; nome: string }[]) {
  return [...membros.map((m) => ({ valor: m.id, rotulo: m.nome })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')),
    { valor: SISTEMA, rotulo: 'Sistema' }];
}
