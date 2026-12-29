import type { DiaDeTreino, MelhoresDoExercicio, SerieFeita } from '../api/tipos';
import { grupoDaMontagem, lerMontagem, textoDoPerfil } from './aparelho';
import { foiEmPlacas, textoDasPlacas } from './cargaEmPlacas';
import { numeroParaTela } from './formatos';
import { SEM_POSICAO } from './progresso';
import { acumular, doDia, marcaDoRegistro } from './recordesPessoais';
import { SEM_GRUPO, volumeDoExercicio } from './relatorio';
import { serieMarcada } from './totaisDoTreino';
import { kgParaTela, textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Progresso por exercício da ficha (22/12): a melhor série de cada dia e a tendência no período. Regra única:
 * - a melhor série do dia é a de maior carga máxima estimada pela fórmula de Epley, `carga × (1 + repetições / 30)`; sem
 *   carga (peso do corpo), a de mais repetições. Série com etapas (Cluster, Rest-pause) entra etapa por etapa;
 * - a tendência compara a melhor série do primeiro e do último dia do período. Com a MESMA carga mandam as repetições (35 kg
 *   × 20 → 35 kg × 12 é queda); com cargas diferentes manda a estimativa, e até 2% de diferença é "estável";
 * - um dia só: "Primeiro registro", sem tendência;
 * - cada posição da alavanca de resistência (`montagem.perfil`) só se compara com ela mesma, e sem posição é um grupo próprio:
 *   a lista mostra a do registro mais recente, e o detalhe deixa trocar.
 * A estimativa só compara: nunca vai à tela (os recordes do app seguem sem 1RM, `recordesPessoais` P7).
 * shortcut: Epley exagera acima de ~12 repetições; trocar a fórmula aqui se o Saraiva pedir outra.
 */

/** Uma série feita, já sem o que não importa para comparar. Carga em kg; `null` = sem carga (peso do corpo). */
export interface MarcaDoDia {
  carga: number | null;
  /** `null` = o aluno marcou a carga e não disse as repetições. */
  repeticoes: number | null;
  placas?: number;
  pesoDaPlacaKg?: number;
}

export interface RegistroDoDia {
  data: string;
  melhor: MarcaDoDia;
  /** Carga × repetições de todas as séries de trabalho do dia (kg); `null` sem carga. */
  volume: number | null;
  series: SerieFeita[];
}

export type Direcao = 'SUBIU' | 'ESTAVEL' | 'CAIU';

export interface Tendencia {
  direcao: Direcao;
  /** Variação relativa entre as duas pontas (0,1 = 10%), só para ordenar. */
  variacao: number;
  primeiro: MarcaDoDia;
  ultimo: MarcaDoDia;
}

/** Os registros do exercício numa posição da alavanca de resistência. */
export interface PosicaoDoExercicio {
  /** O id da posição; '' = sem posição informada. */
  valor: string;
  rotulo: string;
  /** Do dia mais antigo ao mais recente; nunca vazio. */
  registros: RegistroDoDia[];
  tendencia: Tendencia | null;
}

export interface ExercicioNaEvolucao {
  chave: string;
  /** Nulo no exercício livre (fora da biblioteca). */
  exercicioId: string | null;
  nome: string;
  grupo: string;
  /** Da usada por último à mais antiga; nunca vazio. */
  posicoes: PosicaoDoExercicio[];
  /** Os da posição mais recente (`posicoes[0]`), nunca os de posições diferentes juntos. */
  registros: RegistroDoDia[];
  tendencia: Tendencia | null;
}

const MARGEM_ESTAVEL = 0.02;
const EPSILON = 1e-9;
const positivo = (n: number | null | undefined) => (n != null && Number.isFinite(n) && n > 0 ? n : null);

/** Carga máxima estimada (Epley); sem repetições informadas, só a carga conta. Sem carga, as repetições. */
export function forcaDaMarca(m: MarcaDoDia): number {
  return m.carga === null ? (m.repeticoes ?? 0) : m.carga * (1 + (m.repeticoes ?? 0) / 30);
}

function marcasDaSerie(s: SerieFeita): MarcaDoDia[] {
  const semCarga = s.unidade === 'nenhuma';
  const marca = (carga: number | null, repeticoes: number | null): MarcaDoDia[] => {
    const m = { carga: semCarga ? null : positivo(carga), repeticoes: positivo(repeticoes) };
    return m.carga === null && m.repeticoes === null ? [] : [m];
  };
  if (s.etapas?.length) return s.etapas.filter((e) => e.situacao === 'FEITA').flatMap((e) => marca(e.carga ?? s.carga, e.repeticoes));
  return marca(s.carga, s.repeticoes).map((m) => (foiEmPlacas(s) ? { ...m, placas: s.placas as number, pesoDaPlacaKg: s.pesoDaPlacaKg as number } : m));
}

/** A melhor entre as marcas: a com carga ganha da sem carga; empate fica com a de mais carga. */
const melhorDe = (marcas: readonly MarcaDoDia[]): MarcaDoDia =>
  marcas.reduce((a, b) => {
    if ((a.carga === null) !== (b.carga === null)) return a.carga === null ? b : a;
    const d = forcaDaMarca(b) - forcaDaMarca(a);
    return d > EPSILON || (Math.abs(d) <= EPSILON && (b.carga ?? 0) > (a.carga ?? 0)) ? b : a;
  });

/** Compara duas melhores séries pela regra do topo; `null` quando não dá para comparar (uma com carga e outra sem). */
export function tendenciaEntre(primeiro: MarcaDoDia, ultimo: MarcaDoDia): Tendencia | null {
  const semCarga = primeiro.carga === null;
  if (semCarga !== (ultimo.carga === null)) return null;
  const faltaReps = primeiro.repeticoes === null || ultimo.repeticoes === null;
  const mesmaCarga = semCarga || Math.abs((primeiro.carga ?? 0) - (ultimo.carga ?? 0)) < EPSILON;
  // Repetições de um lado só não se comparam: vale a carga.
  const medir = (m: MarcaDoDia) => (faltaReps ? (m.carga ?? 0) : forcaDaMarca(m));
  const [antes, depois] = [medir(primeiro), medir(ultimo)];
  const variacao = antes > 0 ? depois / antes - 1 : 0;
  const estavel = mesmaCarga ? Math.abs(variacao) < EPSILON : Math.abs(variacao) <= MARGEM_ESTAVEL;
  return { direcao: estavel ? 'ESTAVEL' : variacao > 0 ? 'SUBIU' : 'CAIU', variacao: estavel ? 0 : variacao, primeiro, ultimo };
}

/** A tendência do período: o último dia contra o primeiro dia do mesmo jeito (com carga ou sem). */
function tendenciaDosRegistros(registros: readonly RegistroDoDia[]): Tendencia | null {
  const ultimo = registros[registros.length - 1];
  const primeiro = registros.find((r) => (r.melhor.carga === null) === (ultimo.melhor.carga === null));
  return !primeiro || primeiro === ultimo ? null : tendenciaEntre(primeiro.melhor, ultimo.melhor);
}

const SETA: Record<Direcao, string> = { SUBIU: '▲', ESTAVEL: '▬', CAIU: '▼' };
const comSinal = (n: number, casas = 1) => `${n > 0 ? '+' : '−'}${numeroParaTela(Math.abs(n), casas)}`;

/** O que mudou, em número: a carga quando foi ela que andou no sentido da seta; senão as repetições. `null` quando estável. */
function diferenca(t: Tendencia, unidade: UnidadeDeCarga): string | null {
  if (t.direcao === 'ESTAVEL') return null;
  const { primeiro: a, ultimo: b } = t;
  const sentido = t.direcao === 'SUBIU' ? 1 : -1;
  if (a.carga !== null && b.carga !== null && (b.carga - a.carga) * sentido > EPSILON) {
    if (a.placas != null && b.placas != null && a.pesoDaPlacaKg === b.pesoDaPlacaKg) {
      const n = b.placas - a.placas;
      return `${comSinal(n, 0)} ${textoDasPlacas(Math.abs(n)).split(' ')[1]}`;
    }
    return `${comSinal((kgParaTela(b.carga, unidade) ?? 0) - (kgParaTela(a.carga, unidade) ?? 0), 2)} ${unidade}`;
  }
  const reps = (b.repeticoes ?? 0) - (a.repeticoes ?? 0);
  return `${comSinal(reps, 0)} ${Math.abs(reps) === 1 ? 'rep' : 'reps'}`;
}

/** "▲ +5 kg", "▬ estável", "▼ −8 reps". A seta e o sinal dizem o sentido: a cor nunca é a única diferença. */
export const textoDaTendencia = (t: Tendencia, unidade: UnidadeDeCarga): string => `${SETA[t.direcao]} ${diferenca(t, unidade) ?? 'estável'}`;

/** Para o leitor de tela, sem símbolo: "subiu 5 kg", "estável", "caiu 8 reps". */
export function tendenciaFalada(t: Tendencia, unidade: UnidadeDeCarga): string {
  const d = diferenca(t, unidade);
  return d === null ? 'estável' : `${t.direcao === 'SUBIU' ? 'subiu' : 'caiu'} ${d.slice(1)}`;
}

/** "35 kg × 12", "6 placas × 12", "12 reps" (sem carga) ou "35 kg" (repetições não informadas). */
export function textoDaMarca(m: MarcaDoDia, unidade: UnidadeDeCarga): string {
  if (m.carga === null) return `${m.repeticoes ?? 0} ${m.repeticoes === 1 ? 'rep' : 'reps'}`;
  const carga = m.placas != null ? textoDasPlacas(m.placas) : textoDaCarga(m.carga, unidade);
  return m.repeticoes === null ? carga : `${carga} × ${m.repeticoes}`;
}

/** As séries do exercício (em ordem de data) separadas por aparelho e posição (`grupoDaMontagem`), do usado por último ao mais antigo. */
function posicoesDoExercicio(feitas: readonly { data: string; serie: SerieFeita }[]): PosicaoDoExercicio[] {
  const mapa = new Map<string, { rotulo: string | null; porDia: Map<string, SerieFeita[]> }>();
  for (const { data, serie } of feitas) {
    const m = lerMontagem(serie.montagem);
    // Com a montagem em mãos vale a regra do app; sem ela (sem permissão), o grupo que o servidor mandou.
    const valor = (m ? grupoDaMontagem(m) : serie.perfilId) ?? '';
    const porDia = mapa.get(valor)?.porDia ?? new Map<string, SerieFeita[]>();
    porDia.set(data, [...(porDia.get(data) ?? []), serie]);
    // Reinserir deixa a usada por último no fim do mapa, com o nome mais recente.
    mapa.delete(valor);
    mapa.set(valor, { rotulo: !valor ? SEM_POSICAO : m ? (m.perfil ? `${m.apelido} · ${textoDoPerfil(m.perfil)}` : m.apelido) : null, porDia });
  }
  return [...mapa].reverse().map(([valor, { rotulo, porDia }], i) => {
    const registros = [...porDia].map(([data, series]) => ({
      data, series, melhor: melhorDe(series.flatMap(marcasDaSerie)), volume: volumeDoExercicio(series)?.valor ?? null,
    }));
    // Sem `ALUNO_SENSIVEL_LER` o nome não vem: a mesma numeração de `progressoDaPosicao`.
    return { valor, rotulo: rotulo ?? `Posição ${i + 1}`, registros, tendencia: tendenciaDosRegistros(registros) };
  });
}

/** O exercício visto numa posição; a que não existe (o período mudou) volta à mais recente. */
export function naPosicao(e: ExercicioNaEvolucao, valor: string | null): ExercicioNaEvolucao {
  const { registros, tendencia } = e.posicoes.find((p) => p.valor === valor) ?? e.posicoes[0];
  return { ...e, registros, tendencia };
}

/** Todos os exercícios com série de trabalho feita nos dias recebidos (cardio e série sem número nenhum ficam de fora). */
export function exerciciosDaEvolucao(dias: readonly DiaDeTreino[]): ExercicioNaEvolucao[] {
  const mapa = new Map<string, { exercicioId: string | null; nome: string; grupo: string; feitas: { data: string; serie: SerieFeita }[] }>();
  for (const dia of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    for (const e of dia.sessoes.flatMap((s) => s.exercicios)) {
      const series = e.series.filter((s) => s.trabalho && serieMarcada(s) && marcasDaSerie(s).length > 0);
      if (!series.length) continue;
      const chave = e.exercicioId ?? `livre:${e.nome.trim().toLowerCase()}`;
      const atual = mapa.get(chave) ?? { exercicioId: e.exercicioId, nome: e.nome, grupo: e.grupoMuscular || SEM_GRUPO, feitas: [] };
      // O nome e o grupo mais recentes (a biblioteca pode ter mudado no meio do período).
      mapa.set(chave, { ...atual, nome: e.nome, grupo: e.grupoMuscular || atual.grupo });
      atual.feitas.push(...series.map((serie) => ({ data: dia.data, serie })));
    }
  }
  return [...mapa].map(([chave, { feitas, ...e }]) => {
    const posicoes = posicoesDoExercicio(feitas);
    return { chave, ...e, posicoes, registros: posicoes[0].registros, tendencia: posicoes[0].tendencia };
  });
}

export type OrdemDosExercicios = 'RECENTES' | 'EVOLUIRAM' | 'CAIRAM';

export const ORDENS_DOS_EXERCICIOS: { valor: OrdemDosExercicios; rotulo: string }[] = [
  { valor: 'RECENTES', rotulo: 'Mais recentes' },
  { valor: 'EVOLUIRAM', rotulo: 'Mais evoluíram' },
  { valor: 'CAIRAM', rotulo: 'Caíram' },
];

const ultimaData = (e: ExercicioNaEvolucao) => e.registros[e.registros.length - 1].data;

/** Pela última data, pelo que mais subiu ou pelo que mais caiu; sem tendência vai ao fim, e o empate segue a data e o nome. */
export function ordenarExercicios(lista: readonly ExercicioNaEvolucao[], ordem: OrdemDosExercicios): ExercicioNaEvolucao[] {
  const sentido = ordem === 'EVOLUIRAM' ? -1 : 1;
  return [...lista].sort((a, b) => {
    if (ordem !== 'RECENTES') {
      if (!a.tendencia !== !b.tendencia) return a.tendencia ? -1 : 1;
      const d = ((a.tendencia?.variacao ?? 0) - (b.tendencia?.variacao ?? 0)) * sentido;
      if (d) return d;
    }
    return ultimaData(b).localeCompare(ultimaData(a)) || a.nome.localeCompare(b.nome, 'pt-BR');
  });
}

/**
 * As datas com recorde pessoal, pela regra que o app já usa (`recordesPessoais`: carga, repetições na mesma carga ou volume da
 * série; o primeiro dia nunca é recorde). Pede o histórico inteiro do exercício, não só o período da tela, e numa posição só da
 * alavanca (`naPosicao`).
 */
export function datasComRecorde(registros: readonly RegistroDoDia[]): ReadonlySet<string> {
  const datas = new Set<string>();
  let base: MelhoresDoExercicio | null = null;
  for (const r of registros) {
    const marcas = r.series.map((s) => (s.unidade === 'nenhuma' ? null : marcaDoRegistro({ ...s, etapas: s.etapas ?? null })));
    if (doDia(base, marcas).some((x) => x.length > 0)) datas.add(r.data);
    for (const m of marcas) if (m) base = acumular(base, m);
  }
  return datas;
}

/** Explicação do ⓘ, uma ideia por item. */
export const COMO_LEMOS_O_PROGRESSO = [
  'Cada dia mostra a melhor série de trabalho: a que mais rende somando carga e repetições (fórmula de Epley).',
  'A tendência compara o último dia com o primeiro do período. Com a mesma carga, fazer menos repetições é queda.',
  'Diferença de até 2% entre cargas diferentes conta como estável.',
  'Sem carga (peso do corpo), valem as repetições.',
  'Cada posição da alavanca de resistência só se compara com ela mesma. A lista mostra a usada por último.',
] as const;
