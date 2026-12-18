import type { Alimento, ItemDieta } from '../api/tipos';
import type { FiltroDeMidia, OpcaoDeGrupo } from './exerciciosDaBiblioteca';
import { chipDeUmaOpcao, chipDeVarias } from './filtrosDaBiblioteca';
import { inteiroComMilhar, numeroParaTela } from './formatos';
import { equivalencia, macroPredominante, type MacroDaKcal } from './substitutos';
import { MANTER_PADRAO, textoDoResto, type Manter } from './trocaPorEquivalencia';
import { semAcento } from './telas';

/**
 * Escolher o alimento da biblioteca (14/12, `docs/planos/escolher-alimento-modal-14-12.md`): filtros, contagens, origem,
 * ordem e a quantidade sugerida do substituto, para a folha "Escolher alimento" (a casca do "Escolher exercício"). Só lê o
 * que o alimento já tem; nenhuma conta nova de dieta (a quantidade sugerida é a de `dominio/substitutos`).
 */

export interface FiltrosDeAlimentos {
  /** Grupos do alimento (OU; o nome sem espaço nas pontas). */
  grupos: ReadonlySet<string>;
  /** Origens (OU; `origemDoAlimento`). */
  origens: ReadonlySet<string>;
  /** Macro predominante (OU). Só um filtro de exibição. */
  macros: ReadonlySet<string>;
  medida: FiltroDeMidia;
  fibra: FiltroDeMidia;
}

export const SEM_FILTROS_DE_ALIMENTOS: FiltrosDeAlimentos = { grupos: new Set(), origens: new Set(), macros: new Set(), medida: 'TODOS', fibra: 'TODOS' };

export const OPCOES_DE_MACRO: { valor: MacroDaKcal; rotulo: string }[] = [
  { valor: 'proteina', rotulo: 'Proteína' }, { valor: 'carboidrato', rotulo: 'Carboidrato' }, { valor: 'gordura', rotulo: 'Gordura' },
];
const OPCOES_DE_MEDIDA: { valor: FiltroDeMidia; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos' }, { valor: 'COM', rotulo: 'Com medida caseira' }, { valor: 'SEM', rotulo: 'Sem medida caseira' },
];
const OPCOES_DE_FIBRA: { valor: FiltroDeMidia; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos' }, { valor: 'COM', rotulo: 'Com fibra' }, { valor: 'SEM', rotulo: 'Sem fibra' },
];

/**
 * De onde o alimento veio, para separar os quase iguais ("Arroz branco cozido" × "Arroz, tipo 1, cozido"): a tabela pela
 * fonte (TACO, Batel Grill) e, sem ela, pela origem do cadastro. O alimento não guarda quem o criou: não há "criados por você".
 */
export function origemDoAlimento(a: Pick<Alimento, 'fonte' | 'origem'>): string {
  const fonte = semAcento(a.fonte ?? '').trim();
  if (fonte.startsWith('taco')) return 'TACO';
  if (fonte.startsWith('batel')) return 'Batel Grill';
  if (a.origem === 'CATALOGO') return 'Catálogo';
  if (a.origem === 'IMPORTACAO') return 'Importado';
  return 'Consultoria';
}

const grupoDe = (a: Pick<Alimento, 'grupo'>) => a.grupo?.trim() || null;
const temMedida = (a: Pick<Alimento, 'medidasCaseiras'>) => (a.medidasCaseiras?.length ?? 0) > 0;
const temFibra = (a: Pick<Alimento, 'fibra'>) => a.fibra != null;
const passaNoSegmento = (filtro: FiltroDeMidia, tem: boolean) => filtro === 'TODOS' || (filtro === 'COM') === tem;

/** Quantos alimentos de cada valor ("Cereais e derivados 12"), sobre a lista inteira, em ordem alfabética; nulo não vira opção. */
function contarPor<T>(lista: readonly T[], valor: (t: T) => string | null): OpcaoDeGrupo[] {
  const contagem = new Map<string, number>();
  for (const t of lista) {
    const v = valor(t);
    if (v) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  }
  return [...contagem].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([v, n]) => ({ valor: v, rotulo: v, contagem: n }));
}

export const contagemDosGruposDeAlimento = (lista: readonly Alimento[]) => contarPor(lista, grupoDe);
export const contagemDasOrigens = (lista: readonly Alimento[]) => contarPor(lista, origemDoAlimento);
/** P, C e G na ordem fixa, com a contagem (zero também: o filtro existe mesmo sem alimento daquele macro). */
export const contagemDosMacros = (lista: readonly Alimento[]): OpcaoDeGrupo[] =>
  OPCOES_DE_MACRO.map((o) => ({ ...o, contagem: lista.filter((a) => macroPredominante(a) === o.valor).length }));

/** O alimento passa nos filtros do painel (tudo em E; dentro de cada um, OU). */
export function passaNosFiltrosDoAlimento(a: Alimento, f: FiltrosDeAlimentos): boolean {
  return (f.grupos.size === 0 || f.grupos.has(grupoDe(a) ?? ''))
    && (f.origens.size === 0 || f.origens.has(origemDoAlimento(a)))
    && (f.macros.size === 0 || f.macros.has(macroPredominante(a) ?? ''))
    && passaNoSegmento(f.medida, temMedida(a))
    && passaNoSegmento(f.fibra, temFibra(a));
}

/** Cada palavra da busca (sem acento e sem caixa) aparece no nome ou no grupo ("arroz cozido" acha "Arroz, tipo 1, cozido"). */
export function alimentoCoincideComABusca(a: Pick<Alimento, 'nome' | 'grupo'>, busca: string): boolean {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  const texto = semAcento(`${a.nome} ${a.grupo ?? ''}`);
  return palavras.every((p) => texto.includes(p));
}

/** Um chip por filtro ligado, com a chave dele (o ✕ tira só aquele), na ordem do painel. */
export function chipsDosAlimentos(f: FiltrosDeAlimentos): { chave: keyof FiltrosDeAlimentos; texto: string }[] {
  const porNome = (s: ReadonlySet<string>) => [...s].map((v) => ({ valor: v, rotulo: v }));
  return [
    ...chipDeVarias('Grupo', f.grupos, porNome(f.grupos)).map((c) => ({ ...c, chave: 'grupos' as const })),
    ...chipDeVarias('Origem', f.origens, porNome(f.origens)).map((c) => ({ ...c, chave: 'origens' as const })),
    ...chipDeVarias('Macro predominante', f.macros, OPCOES_DE_MACRO).map((c) => ({ ...c, chave: 'macros' as const })),
    ...chipDeUmaOpcao('Medida caseira', f.medida, 'TODOS', OPCOES_DE_MEDIDA).map((c) => ({ ...c, chave: 'medida' as const })),
    ...chipDeUmaOpcao('Fibra', f.fibra, 'TODOS', OPCOES_DE_FIBRA).map((c) => ({ ...c, chave: 'fibra' as const })),
  ];
}

/** Tira um filtro só; chave desconhecida não muda nada. */
export function semOFiltroDoAlimento(f: FiltrosDeAlimentos, chave: string): FiltrosDeAlimentos {
  switch (chave) {
    case 'grupos': return { ...f, grupos: new Set() };
    case 'origens': return { ...f, origens: new Set() };
    case 'macros': return { ...f, macros: new Set() };
    case 'medida': return { ...f, medida: 'TODOS' };
    case 'fibra': return { ...f, fibra: 'TODOS' };
    default: return f;
  }
}

/** Chave estável dos filtros (os conjuntos em ordem). */
export const chaveDosFiltrosDoAlimento = (f: FiltrosDeAlimentos) =>
  JSON.stringify([[...f.grupos].sort(), [...f.origens].sort(), [...f.macros].sort(), f.medida, f.fibra]);

/** Ao abrir pelo "Trocar alimento" ou "Adicionar substituto": filtrado pelo macro predominante do item (um chip que se tira). */
export function filtrosDoAlimentoAoAbrir(item: Partial<Pick<ItemDieta, MacroDaKcal>> | undefined): FiltrosDeAlimentos {
  const macro = item ? macroPredominante(item) : null;
  return macro ? { ...SEM_FILTROS_DE_ALIMENTOS, macros: new Set([macro]) } : SEM_FILTROS_DE_ALIMENTOS;
}

export function rotuloDoMostrarAlimentos(quantos: number): string {
  return quantos === 1 ? 'Mostrar 1 alimento' : `Mostrar ${inteiroComMilhar(quantos)} alimentos`;
}

export type OrdemDosAlimentos = 'nome' | 'parecido';
export const OPCOES_DE_ORDEM: { valor: OrdemDosAlimentos; rotulo: string }[] = [
  { valor: 'nome', rotulo: 'Nome' }, { valor: 'parecido', rotulo: 'Mais parecido com o atual' },
];

export const porNome = (lista: Alimento[]): Alimento[] => [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

/**
 * "Mais parecido com o atual" (só no substituto): primeiro os de mesmo macro predominante, depois a menor diferença entre a
 * kcal da quantidade sugerida e a do item; sem quantidade sugerida (ou sem kcal), no fim; empate pelo nome.
 */
export function porParecido(item: ItemDieta, lista: Alimento[]): Alimento[] {
  const macro = macroPredominante(item);
  const chave = (a: Alimento): [number, number] => {
    // Pelo macro do item e, sem ele no alimento, pelas calorias (não só por elas, que igualariam todos): o "parecido" é o que se afasta menos em kcal.
    const kcal = ((macro && equivalencia(item, a, macro)) || equivalencia(item, a, 'kcal'))?.valores.kcal ?? null;
    const distancia = kcal != null && item.kcal != null ? Math.abs(kcal - item.kcal) : Number.POSITIVE_INFINITY;
    return [macro && macroPredominante(a) === macro ? 0 : 1, distancia];
  };
  const chaves = new Map(lista.map((a) => [a.id, chave(a)]));
  return [...lista].sort((a, b) => {
    const [ma, da] = chaves.get(a.id)!;
    const [mb, db] = chaves.get(b.id)!;
    if (ma !== mb) return ma - mb;
    if (da !== db) return da === Number.POSITIVE_INFINITY ? 1 : db === Number.POSITIVE_INFINITY ? -1 : da - db;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}

/** "110 g · ≈ mesmas calorias" ou "110 g · diferença de +8 kcal": a quantidade que o substituto novo grava (`novoSubstituto`) e o que sobra; nulo sem dado para calcular. */
export function textoDaQuantidadeSugerida(item: ItemDieta, a: Alimento, manter: Manter = MANTER_PADRAO): string | null {
  const t = equivalencia(item, a, manter);
  if (!t) return null;
  const resto = textoDoResto(t);
  return `${numeroParaTela(t.quantidade!)} ${t.unidade}${resto ? ` · ${resto}` : ''}`;
}

/** A categoria do ícone pelo grupo do catálogo (sem acento e sem caixa); outro grupo ou sem grupo = nula (ícone genérico). */
export type CategoriaDoAlimento =
  | 'cereais' | 'verduras' | 'frutas' | 'carnes' | 'ovos' | 'pescados' | 'leite' | 'leguminosas' | 'gorduras' | 'doces' | 'bebidas' | 'nozes' | 'pratos';

const CATEGORIAS: [RegExp, CategoriaDoAlimento][] = [
  [/^(cereais|massas|polentas|risotos)/, 'cereais'],
  [/^verduras|^saladas/, 'verduras'],
  [/^frutas/, 'frutas'],
  [/^carnes/, 'carnes'],
  [/^ovos/, 'ovos'],
  [/^pescados|^sushis/, 'pescados'],
  [/^leite|^queijos/, 'leite'],
  [/^leguminosas/, 'leguminosas'],
  [/^gorduras|^molhos/, 'gorduras'],
  [/^produtos acucarados|^sobremesas/, 'doces'],
  [/^bebidas|^sucos/, 'bebidas'],
  [/^nozes/, 'nozes'],
  [/^pratos/, 'pratos'],
];

export function categoriaDoAlimento(grupo: string | null | undefined): CategoriaDoAlimento | null {
  const g = semAcento(grupo ?? '').trim();
  return g ? CATEGORIAS.find(([re]) => re.test(g))?.[1] ?? null : null;
}
