import { dataParaTela, domingoDaSemana, segundaDaSemana } from '../dominio/formatos';
import { semAcento } from '../dominio/telas';
import { dataValida, type Novidade, type TipoDaNovidade } from './leitura';

/**
 * Regras puras da área de Novidades do treinador (lista, contagem, janela ao entrar e busca). A tela só desenha; o
 * estado "já vi" vem do servidor (`GET /novidades/estado`) e as permissões da sessão.
 */

/** Rascunho só no desenvolvimento ou num build com a chave de prévia; produção nunca mostra (o texto ainda vai no bundle). */
export function mostraRascunhos(ambiente: { nodeEnv?: string; previa?: string }): boolean {
  return ambiente.nodeEnv !== 'production' || ambiente.previa === '1';
}

/** O ambiente deste build: as variáveis são lidas pelo nome literal para o Babel embuti-las no export. */
export const RASCUNHOS_NESTE_BUILD = mostraRascunhos({ nodeEnv: process.env.NODE_ENV, previa: process.env.EXPO_PUBLIC_NOVIDADES_RASCUNHOS });

/**
 * O que esta pessoa da equipe pode ver: as de público `treinador`, publicadas (e rascunhos, se o build mostra), cujo `para` está vazio
 * ou bate com alguma permissão.
 */
export function visiveisPara(novidades: readonly Novidade[], pode: (codigo: string) => boolean, rascunhos: boolean): Novidade[] {
  return novidades.filter((n) => n.publico === 'treinador' && (n.status === 'publicado' || rascunhos) && (n.para.length === 0 || n.para.some(pode)));
}

/** Estado do servidor somado ao que a tela já marcou e ainda não voltou (otimista). `null` = desconhecido. */
export interface EstadoConhecido { vistas: ReadonlySet<string>; adiadoHoje: boolean }

export const naoVistas = (lista: readonly Novidade[], estado: EstadoConhecido | null): Novidade[] =>
  estado ? lista.filter((n) => !estado.vistas.has(n.id)) : [];

/** O que a janela de entrada mostra: os destaques não vistos (mais novo primeiro) e quantas outras não vistas sobram. */
export function conteudoDaJanela(lista: readonly Novidade[], estado: EstadoConhecido | null): { destaques: Novidade[]; outras: number } {
  const pendentes = naoVistas(lista, estado);
  return { destaques: pendentes.filter((n) => n.destaque), outras: pendentes.filter((n) => !n.destaque).length };
}

/** Abre só com estado conhecido, sem adiamento de hoje e com algum destaque não visto. */
export const janelaDeveAbrir = (lista: readonly Novidade[], estado: EstadoConhecido | null): boolean =>
  !!estado && !estado.adiadoHoje && conteudoDaJanela(lista, estado).destaques.length > 0;

/** "+3 melhorias e correções" (o cartão do fim da janela, que leva à página filtrada em "Só não vistas"). */
export const textoDasOutras = (n: number): string => (n === 1 ? '+1 melhoria ou correção' : `+${n} melhorias e correções`);

/** A página com o filtro "Só não vistas" já ligado (o cartão "+N" da janela de entrada abre aqui). */
export const ROTA_DAS_NAO_VISTAS = '/treinador/novidades?filtro=nao-vistas';
/** Valor do `?filtro=` que liga "Só não vistas". */
export const FILTRO_NAO_VISTAS = 'nao-vistas';

/** Bolinha ativa da navegação da janela: o índice vai de 0 a `total - 1` e nunca sai disso (seta, bolinha e teclado usam). */
export const irPara = (indice: number, total: number): number => Math.max(0, Math.min(total - 1, indice));

export const ROTULO_DO_TIPO: Record<TipoDaNovidade, string> = { novidade: 'Novidade', melhoria: 'Melhoria', correcao: 'Correção' };

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** "2026-12-08" → "Dezembro de 2026" (pela string, sem `Date`: meia-noite UTC cairia no dia anterior em Brasília). */
export const rotuloDoMes = (data: string): string => `${MESES[Number(data.slice(5, 7)) - 1] ?? ''} de ${data.slice(0, 4)}`;

/** Agrupa por mês na ordem recebida (a lista já vem do mais novo para o mais antigo). */
export function porMes(lista: readonly Novidade[]): { chave: string; rotulo: string; itens: Novidade[] }[] {
  const grupos: { chave: string; rotulo: string; itens: Novidade[] }[] = [];
  for (const n of lista) {
    const chave = n.data.slice(0, 7);
    const grupo = grupos.find((g) => g.chave === chave);
    if (grupo) grupo.itens.push(n);
    else grupos.push({ chave, rotulo: rotuloDoMes(n.data), itens: [n] });
  }
  return grupos;
}

const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-12-14" → "14/12, seg" (a data do cabeçalho do cartão; pela string e `Date.UTC`: o dia da semana não depende do fuso). */
export function dataComSemana(data: string): string {
  const [a, m, d] = [Number(data.slice(0, 4)), Number(data.slice(5, 7)), Number(data.slice(8, 10))];
  return `${data.slice(8, 10)}/${data.slice(5, 7)}, ${DIAS_DA_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}`;
}

/** "14 a 20/12", ou "28/11 a 04/12" quando a semana vira o mês. `segunda`: a segunda-feira dela. */
export function textoDaSemana(segunda: string): string {
  const [, m1, d1] = segunda.split('-');
  const [, m2, d2] = domingoDaSemana(segunda).split('-');
  return m1 === m2 ? `${d1} a ${d2}/${m2}` : `${d1}/${m1} a ${d2}/${m2}`;
}

/** `?semana=AAAA-MM-DD` (a linha "Novidades da semana" do sino): a segunda-feira da semana, ou nulo se não é uma data. */
export const semanaDoEndereco = (valor: unknown): string | null => (typeof valor === 'string' && dataValida(valor) ? segundaDaSemana(valor) : null);

/** `semana`: a segunda-feira (AAAA-MM-DD) da semana escolhida; só vem do endereço. */
export interface FiltroDasNovidades { tipo: TipoDaNovidade | null; area: string | null; semana: string | null; soNaoVistas: boolean }
export const SEM_FILTRO: FiltroDasNovidades = { tipo: null, area: null, semana: null, soNaoVistas: false };
export const filtroAtivo = (f: FiltroDasNovidades): boolean => !!f.tipo || !!f.area || !!f.semana || f.soNaoVistas;

/**
 * Busca sem acento nem caixa no título, resumo, área e corpo; tipo e área exatos. `naoVistas` é a foto dos ids não vistos
 * de quando "Só não vistas" foi ligado: com ela o item some do filtro só quando a pessoa o liga de novo, não no instante em
 * que aparece na tela e conta como visto (senão a lista encolheria enquanto se rola). Sem a foto (estado do servidor ainda
 * desconhecido), o "Só não vistas" não filtra nada.
 */
export function filtrar(lista: readonly Novidade[], filtro: FiltroDasNovidades, busca: string, naoVistas: ReadonlySet<string> | null = null): Novidade[] {
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  return lista.filter((n) => {
    if (filtro.tipo && n.tipo !== filtro.tipo) return false;
    if (filtro.area && n.area !== filtro.area) return false;
    if (filtro.semana && segundaDaSemana(n.data) !== filtro.semana) return false;
    if (filtro.soNaoVistas && naoVistas && !naoVistas.has(n.id)) return false;
    if (!termos.length) return true;
    const texto = semAcento(`${n.titulo} ${n.resumo} ${n.area} ${n.corpo}`);
    return termos.every((t) => texto.includes(t));
  });
}

/** Áreas que existem na lista (em ordem alfabética, sem acento pesando), para o filtro. */
export const areasDa = (lista: readonly Novidade[]): string[] =>
  [...new Set(lista.map((n) => n.area))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/**
 * As áreas do filtro: só as que trazem pelo menos uma novidade (com a busca e os outros filtros valendo), da maior contagem para
 * a menor (empate: ordem alfabética); a área escolhida fica sempre, para dar para desligar. `todas` mostra também as com zero.
 */
export function areasDoFiltro(areas: readonly string[], contagens: Record<string, number>, escolhida: string | null, todas: boolean): string[] {
  const total = (a: string) => contagens[a] ?? 0;
  return areas
    .filter((a) => todas || total(a) > 0 || a === escolhida)
    .sort((x, y) => total(y) - total(x) || x.localeCompare(y, 'pt-BR'));
}

/** "Por área" do mês (`AAAA-MM`): só as áreas com itens nele, da maior contagem para a menor. */
export function areasDoMes(lista: readonly Novidade[], mes: string): { area: string; total: number }[] {
  const porArea = new Map<string, number>();
  for (const n of lista) if (n.data.startsWith(mes)) porArea.set(n.area, (porArea.get(n.area) ?? 0) + 1);
  return [...porArea].map(([area, total]) => ({ area, total })).sort((x, y) => y.total - x.total || x.area.localeCompare(y.area, 'pt-BR'));
}

export function chipsDoFiltro(filtro: FiltroDasNovidades): { chave: 'tipo' | 'area' | 'semana' | 'soNaoVistas'; texto: string }[] {
  return [
    ...(filtro.semana ? [{ chave: 'semana' as const, texto: `Semana: ${textoDaSemana(filtro.semana)}` }] : []),
    ...(filtro.tipo ? [{ chave: 'tipo' as const, texto: `Tipo: ${ROTULO_DO_TIPO[filtro.tipo]}` }] : []),
    ...(filtro.area ? [{ chave: 'area' as const, texto: `Área: ${filtro.area}` }] : []),
    ...(filtro.soNaoVistas ? [{ chave: 'soNaoVistas' as const, texto: 'Só não vistas' }] : []),
  ];
}

/** Quantas novidades cada opção do filtro lateral traria, com a busca e os OUTROS filtros valendo (a própria faceta não conta). */
export function contagensDoFiltro(lista: readonly Novidade[], filtro: FiltroDasNovidades, busca: string, naoVistas: ReadonlySet<string> | null): {
  tipos: Record<TipoDaNovidade, number>; areas: Record<string, number>; naoVistas: number;
} {
  const quantas = (f: FiltroDasNovidades) => filtrar(lista, f, busca, naoVistas).length;
  return {
    tipos: { novidade: quantas({ ...filtro, tipo: 'novidade' }), melhoria: quantas({ ...filtro, tipo: 'melhoria' }), correcao: quantas({ ...filtro, tipo: 'correcao' }) },
    areas: Object.fromEntries(areasDa(lista).map((a) => [a, quantas({ ...filtro, area: a })])),
    naoVistas: quantas({ ...filtro, soNaoVistas: true }),
  };
}

/** "Neste mês": as novidades do mês (`AAAA-MM`) por tipo. */
export function resumoDoMes(lista: readonly Novidade[], mes: string): Record<TipoDaNovidade, number> {
  const doMes = lista.filter((n) => n.data.startsWith(mes));
  return { novidade: doMes.filter((n) => n.tipo === 'novidade').length, melhoria: doMes.filter((n) => n.tipo === 'melhoria').length, correcao: doMes.filter((n) => n.tipo === 'correcao').length };
}

/** O mês de hoje em Brasília (`AAAA-MM`), o do cartão "Neste mês". */
export const mesDeHoje = (agora: Date = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(agora).slice(0, 7);

/** Textos do resumo: "3 novidades", "1 melhoria", "0 correções". */
export const PLURAL_DO_TIPO: Record<TipoDaNovidade, { um: string; varios: string }> = {
  novidade: { um: 'novidade', varios: 'novidades' }, melhoria: { um: 'melhoria', varios: 'melhorias' }, correcao: { um: 'correção', varios: 'correções' },
};

/**
 * Arranjo da página, medido na largura útil da `Tela`: ocupa a largura toda, sem esticar o texto. `completo`: filtros (260,
 * na lateral esquerda) | feed em grade (o que sobrar) | resumo (280, na lateral direita); `filtros`: filtros | feed, com o
 * "Neste mês" no topo do feed (também o das telas largas quando não
 * `cabeAColunaDoResumo`); `estreito`: só o feed, com o botão "Filtros" no topo. Cada cartão da grade fica entre 500 e
 * 720: as colunas são as que cabem com 500 (até 4); o que sobra das colunas cheias vira largura do cartão, no máximo 720.
 */
export const LARGURA_DOS_FILTROS = 260;
export const LARGURA_DO_RESUMO = 280;
export const VAO_DAS_COLUNAS = 32;
export const CARTAO_MINIMO = 500;
export const CARTAO_MAXIMO = 720;
export const VAO_DA_GRADE = 24;
export const COLUNAS_MAXIMAS = 4;

/**
 * A coluna do resumo só entra com pelo menos 3 áreas no "Por área" do mês: com menos (o começo de cada mês), ela acaba muito
 * antes da base numa tela alta e deixa faixa vazia (em 3440 × 1440, com 2 áreas sobram 888 px). Sem ela, o arranjo `filtros`.
 */
export const cabeAColunaDoResumo = (lista: readonly Novidade[], mes: string): boolean => areasDoMes(lista, mes).length >= 3;

export interface ArranjoDasNovidades { arranjo: 'estreito' | 'filtros' | 'completo'; feed: number; colunas: number }

export function arranjoDasNovidades(largura: number, temResumo = true): ArranjoDasNovidades {
  const util = Math.max(0, Math.floor(largura));
  const comFiltros = util - LARGURA_DOS_FILTROS - VAO_DAS_COLUNAS;
  const comTudo = comFiltros - LARGURA_DO_RESUMO - VAO_DAS_COLUNAS;
  const colunasDe = (feed: number) => Math.max(1, Math.min(COLUNAS_MAXIMAS, Math.floor((feed + VAO_DA_GRADE) / (CARTAO_MINIMO + VAO_DA_GRADE))));
  if (temResumo && comTudo >= CARTAO_MINIMO) return { arranjo: 'completo', feed: comTudo, colunas: colunasDe(comTudo) };
  if (comFiltros >= CARTAO_MINIMO) return { arranjo: 'filtros', feed: comFiltros, colunas: colunasDe(comFiltros) };
  return { arranjo: 'estreito', feed: util, colunas: 1 };
}

/**
 * A frase que abre o detalhe da novidade, sem repetir o que vem embaixo: corpo que já começa por um parágrafo se basta (nulo);
 * corpo que começa pela lista (ou por título) leva só a primeira frase do resumo; sem corpo, o resumo inteiro.
 */
export function fraseDoDetalhe({ resumo, corpo }: Pick<Novidade, 'resumo' | 'corpo'>): string | null {
  if (!corpo.trim()) return resumo;
  return /^\s*([-*]|#{1,6})\s/.test(corpo) ? /^.*?[.!?](?=\s|$)/s.exec(resumo)?.[0] ?? resumo : null;
}

/** "08/12/2026 · Treino" (a linha de metadados do item). */
export const metadadosDoItem = (n: Novidade): string => `${dataParaTela(n.data)} · ${n.area}`;

/** Lote do `POST /novidades/vistas` (o servidor aceita até 200 por chamada). */
export const LOTE_DE_VISTAS = 200;
export function emLotes<T>(itens: readonly T[], tamanho = LOTE_DE_VISTAS): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** Vídeo que não é do YouTube abre fora do app (regra do projeto); o capítulo vai como fragmento de tempo (`#t=65`). */
export function linkNoTempo(url: string, segundos: number): string {
  const base = url.replace(/#.*$/, '');
  return segundos > 0 ? `${base}#t=${segundos}` : base;
}
