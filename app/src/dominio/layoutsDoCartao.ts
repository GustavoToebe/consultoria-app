// Os 4 layouts do cartão de compartilhar o treino: só dados e regras. O cartão só mostra números que existem.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ExercicioPlano, RecordesDoPacote } from '../api/tipos';
import { diaDaSemana } from './agenda';
import { cortar, subtituloDoCartao, type ExercicioDaLista, type NumerosDoTreino } from './cartaoDoTreino';
import type { CorDoTipoDeSerie } from './coresDeSerie';
import { dataCurta, numeroParaTela, somarDias } from './formatos';
import { nomesCurtosDosTipos } from './inspetorDoTreino';
import { marcaDoRegistro, serieSimples, type Recorde, type RegistroParaRecorde } from './recordesPessoais';
import { kgParaTela, textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

// ---- Escolha do layout ----

export const LAYOUTS_DO_CARTAO = [
  { id: 'classico', rotulo: 'Clássico' },
  { id: 'lista', rotulo: 'Lista do treino' },
  { id: 'melhores', rotulo: 'Melhores séries' },
  { id: 'semana', rotulo: 'Semana' },
] as const;

export type LayoutDoCartao = (typeof LAYOUTS_DO_CARTAO)[number]['id'];

/** `null` = o layout pode ser usado. */
export function motivoSemLayout(layout: LayoutDoCartao, melhores: readonly MelhorSerie[]): string | null {
  return layout === 'melhores' && !melhores.length ? 'Precisa de séries com carga' : null;
}

const chaveDoLayout = (usuarioId: string) => `treinos:${usuarioId}:layout-do-cartao`;

/** Último layout usado neste aparelho; sem valor, valor desconhecido ou erro = clássico. Nunca lança. */
export async function lerLayoutDoCartao(usuarioId: string): Promise<LayoutDoCartao> {
  try {
    const guardado = await AsyncStorage.getItem(chaveDoLayout(usuarioId));
    return LAYOUTS_DO_CARTAO.find((l) => l.id === guardado)?.id ?? 'classico';
  } catch {
    return 'classico';
  }
}

/** Nunca lança: sem gravar, só abre no clássico da próxima vez. */
export async function guardarLayoutDoCartao(usuarioId: string, layout: LayoutDoCartao): Promise<void> {
  try {
    await AsyncStorage.setItem(chaveDoLayout(usuarioId), layout);
  } catch {
    // preferência de conveniência: não há o que avisar
  }
}

// ---- Comum ----

/** "Segunda · Costas · 21/12" (o "foco" é o nome do treino). */
export function linhaDoTreino(nomeDoTreino: string, data: string): string {
  return `${diaDaSemana(data).replace('-feira', '')} · ${cortar(nomeDoTreino, 30)} · ${dataCurta(data)}`;
}

export interface NumeroDoCartao {
  rotulo: 'Duração' | 'Volume' | 'Séries';
  valor: string;
}

/** Duração, volume e séries; o que não existe ("—" ou zero) não entra. */
export function numerosDoCartao({ duracao, volume, series }: NumerosDoTreino): NumeroDoCartao[] {
  const todos: NumeroDoCartao[] = [
    { rotulo: 'Duração', valor: duracao },
    { rotulo: 'Volume', valor: volume },
    { rotulo: 'Séries', valor: String(series) },
  ];
  return todos.filter((n) => existe(n.valor));
}

const existe = (valor: string) => valor !== '—' && valor !== '0' && !valor.startsWith('0 ');

/** "Costas · 21/12 · 52 min"; com `comVolume`, "… · 8.240 kg" (layout da semana). */
export function resumoEmUmaLinha(nomeDoTreino: string, data: string, numeros: NumerosDoTreino, comVolume = false): string {
  const partes = [numeros.duracao, ...(comVolume ? [numeros.volume] : [])].filter(existe);
  return [subtituloDoCartao(nomeDoTreino, data), ...partes].join(' · ');
}

// ---- Lista do treino ----

const MAXIMO_NA_LISTA = 6;

export interface ListaDoCartao {
  exercicios: { nome: string; tipos: { codigo: string; texto: string; cor: CorDoTipoDeSerie | null }[] }[];
  /** "+ 2 exercícios"; `null` quando todos couberam. */
  mais: string | null;
}

/** Recebe o `exerciciosDoCartao` (só série feita). Tipo com nome curto: "Aquec. 1×". */
export function listaDoCartao(exercicios: readonly ExercicioDaLista[]): ListaDoCartao {
  const nomes = [...new Set(exercicios.flatMap((e) => e.tipos.map((t) => t.nome)))];
  const curtos = nomesCurtosDosTipos(nomes);
  const resto = exercicios.length - MAXIMO_NA_LISTA;
  return {
    exercicios: exercicios.slice(0, MAXIMO_NA_LISTA).map((e) => ({
      nome: e.nome,
      tipos: e.tipos.map((t) => ({ codigo: t.codigo, texto: `${curtos[nomes.indexOf(t.nome)]} ${t.quantidade}×`, cor: t.cor })),
    })),
    mais: resto > 0 ? `+ ${resto} ${resto === 1 ? 'exercício' : 'exercícios'}` : null,
  };
}

// ---- Melhores séries ----

export interface MelhorSerie {
  nome: string;
  /** kg. */
  carga: number;
  repeticoes: number;
  recorde: boolean;
  /** kg; a maior carga de antes, só quando a série passou dela. */
  cargaAnterior: number | null;
}

export interface EntradaDasMelhores {
  /** Os exercícios como valeram no dia (`dia.diaDe`). */
  exercicios: readonly ExercicioPlano[];
  registroDe: (serieUid: string) => Parameters<typeof marcaDoRegistro>[0];
  /** `dia.recordesDe`. */
  recordesDe: (exercicio: ExercicioPlano) => Readonly<Record<string, readonly Recorde[]>>;
  /** Para a diferença do recorde de carga. */
  recordesDoPacote: RecordesDoPacote | null | undefined;
  registros: readonly RegistroParaRecorde[];
  versaoId: string;
  data: string;
}

/** Até 3 linhas, uma por exercício: os recordes primeiro, depois na ordem do treino. */
export function melhoresSeries(entrada: EntradaDasMelhores): MelhorSerie[] {
  const linhas = entrada.exercicios.flatMap((e): MelhorSerie[] => {
    const doRecorde = Object.values(entrada.recordesDe(e)).flat();
    const candidatas = doRecorde.length
      ? doRecorde
      : e.series.flatMap((s) => (serieSimples(e, s) ? (marcaDoRegistro(entrada.registroDe(s.uid)) ?? []) : []));
    const melhor = [...candidatas].sort((a, b) => b.carga - a.carga || b.repeticoes - a.repeticoes)[0];
    if (!melhor) return [];
    const antes = doRecorde.length ? maiorCargaAntes(entrada, e) : null;
    return [
      {
        nome: e.nome,
        carga: melhor.carga,
        repeticoes: melhor.repeticoes,
        recorde: doRecorde.length > 0,
        cargaAnterior: antes != null && melhor.carga > antes ? antes : null,
      },
    ];
  });
  return linhas.sort((a, b) => Number(b.recorde) - Number(a.recorde)).slice(0, 3);
}

// A base de `recordesDoExercicio`, só a carga: o pacote mais o registrado depois do corte, fora esta linha do treino.
// shortcut: não descarta série com técnica sem etapas (exigiria `serieDaVersao`); se a diferença sair menor ou sumir,
// exportar a base de `recordesPessoais` e usar aqui.
function maiorCargaAntes({ recordesDoPacote, registros, versaoId, data }: EntradaDasMelhores, e: ExercicioPlano): number | null {
  if (!recordesDoPacote || !e.exercicioId) return null;
  let maior = recordesDoPacote.exercicios[e.exercicioId]?.maiorCarga ?? 0;
  for (const r of registros) {
    if (r.exercicioId !== e.exercicioId || r.data < recordesDoPacote.ate || r.data > data) continue;
    if (r.data === data && r.planoVersaoId === versaoId && r.exercicioUid === e.uid) continue;
    maior = Math.max(maior, marcaDoRegistro(r)?.carga ?? 0);
  }
  return maior || null;
}

/** "60 kg × 8" e, no recorde de carga, "+2,5" (na unidade da tela). */
export function textoDaMelhorSerie(m: MelhorSerie, unidade: UnidadeDeCarga): { serie: string; aMais: string | null } {
  const serie = `${textoDaCarga(m.carga, unidade)} × ${m.repeticoes}`;
  if (m.cargaAnterior == null) return { serie, aMais: null };
  const diferenca = kgParaTela(m.carga, unidade)! - kgParaTela(m.cargaAnterior, unidade)!;
  return { serie, aMais: `+${numeroParaTela(diferenca, 2)}` };
}

// ---- Semana ----

export interface DiaDaSemanaNoCartao {
  data: string;
  /** "S", "T", "Q", "D"... */
  letra: string;
  numero: number;
  treinou: boolean;
  hoje: boolean;
}

/** Os 7 dias que terminam hoje. `porDia` é o de `useMapaDeTreinos`. */
export function ultimosSeteDias(hoje: string, porDia: ReadonlyMap<string, unknown>): DiaDaSemanaNoCartao[] {
  return Array.from({ length: 7 }, (_, i) => {
    const data = somarDias(hoje, i - 6);
    return { data, letra: diaDaSemana(data)[0]!, numero: Number(data.slice(8, 10)), treinou: porDia.has(data), hoje: data === hoje };
  });
}

/** "2 semanas seguidas"; sem sequência = `null`. */
export function textoDaSequencia(semanas: number): string | null {
  return semanas > 0 ? `${semanas} ${semanas === 1 ? 'semana seguida' : 'semanas seguidas'}` : null;
}
