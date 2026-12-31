// Os layouts do cartão de compartilhar (6 do treino e 2 do cardio): só dados e regras. O cartão só mostra números que existem.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Configuracao, ExercicioPlano, RecordesDoPacote } from '../api/tipos';
import { diaDaSemana } from './agenda';
import { cortar, subtituloDoCartao, type ExercicioDaLista, type NumeroDoCartao } from './cartaoDoTreino';
import { motivoSemConquistas, type ConquistasDoTreino } from './conquistasDoCartao';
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
  { id: 'conquistas', rotulo: 'Conquistas' },
  { id: 'elo', rotulo: 'Elo' },
] as const;

export type LayoutDoCartao = (typeof LAYOUTS_DO_CARTAO)[number]['id'];

/** `null` = o layout pode ser usado. */
export function motivoSemLayout(layout: LayoutDoCartao, tem: { melhores: readonly unknown[]; exercicios: readonly unknown[]; conquistas?: ConquistasDoTreino }): string | null {
  if (layout === 'conquistas' || layout === 'elo') return motivoSemConquistas(layout, tem.conquistas ?? { estado: 'fora' });
  if (layout === 'melhores' && !tem.melhores.length) return 'Precisa de séries com carga';
  return layout === 'lista' && !tem.exercicios.length ? 'Precisa de séries feitas' : null;
}

/** Sem gamificação na consultoria, Conquistas e Elo não aparecem (recurso que não existe some da tela). */
export const layoutsDoTreino = (conquistas: ConquistasDoTreino) => LAYOUTS_DO_CARTAO.filter(({ id }) => conquistas.estado !== 'fora' || (id !== 'conquistas' && id !== 'elo'));

/** Os da imagem do cardio, fora da lista acima: os de força não mudam e a escolha destes não é lembrada. */
export const LAYOUTS_DO_CARDIO = [
  { id: 'cardio', rotulo: 'Cardio' },
  { id: 'hoje', rotulo: 'Hoje teve' },
] as const;

export type LayoutDoCardio = (typeof LAYOUTS_DO_CARDIO)[number]['id'];
export type LayoutDaImagem = LayoutDoCartao | LayoutDoCardio;

/** `null` = o layout pode ser usado. `cardio` é o `imagemDoCardio`; `hoje`, as `linhasDoHoje`. */
export function motivoSemLayoutDeCardio(layout: LayoutDoCardio, tem: { cardio: object | null; hoje: readonly unknown[] }): string | null {
  if (layout === 'cardio') return tem.cardio ? null : 'Precisa de um cardio registrado';
  return tem.hoje.length ? null : 'Precisa de um treino ou cardio feito';
}

const chaveDoLayout =(usuarioId: string) => `treinos:${usuarioId}:layout-do-cartao`;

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

/** "Costas · 21/12 · 52 min"; com `comVolume`, "… · 8.240 kg" (layout da semana). */
export function resumoEmUmaLinha(nomeDoTreino: string, data: string, numeros: readonly NumeroDoCartao[], comVolume = false): string {
  const partes = numeros.filter((n) => n.rotulo === 'Duração' || (comVolume && n.rotulo === 'Volume')).map((n) => n.valor);
  return [subtituloDoCartao(nomeDoTreino, data), ...partes].join(' · ');
}

// ---- Lista do treino ----

export const MAXIMO_NA_LISTA = 6;

export interface ListaDoCartao {
  exercicios: { nome: string; tipos: { codigo: string; texto: string; cor: CorDoTipoDeSerie | null }[] }[];
  /** "+ 2 exercícios"; `null` quando todos couberam. */
  mais: string | null;
}

/** Recebe o `exerciciosDoCartao` (só série feita). Tipo com nome curto: "Aquec. 1×". `maximo`: menos, se não couber no formato. */
export function listaDoCartao(exercicios: readonly ExercicioDaLista[], maximo = MAXIMO_NA_LISTA): ListaDoCartao {
  const nomes = [...new Set(exercicios.flatMap((e) => e.tipos.map((t) => t.nome)))];
  const curtos = nomesCurtosDosTipos(nomes);
  const resto = exercicios.length - maximo;
  return {
    exercicios: exercicios.slice(0, maximo).map((e) => ({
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
  metodologia: Configuracao | null | undefined;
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
      : e.series.flatMap((s) => (serieSimples(e, s, entrada.metodologia) ? (marcaDoRegistro(entrada.registroDe(s.uid)) ?? []) : []));
    const melhor = [...candidatas].sort((a, b) => b.carga - a.carga || b.repeticoes - a.repeticoes)[0];
    if (!melhor) return [];
    const antes = doRecorde.length ? maiorCargaAntes(entrada, e, melhor.perfilId) : null;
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
function maiorCargaAntes({ recordesDoPacote, registros, versaoId, data }: EntradaDasMelhores, e: ExercicioPlano, perfilId?: string): number | null {
  if (!recordesDoPacote || !e.exercicioId) return null;
  // Posições diferentes da alavanca não se comparam: a base é a da posição do recorde (sem posição, a do exercício).
  let maior = recordesDoPacote.exercicios[perfilId ? `${e.exercicioId}|${perfilId}` : e.exercicioId]?.maiorCarga ?? 0;
  for (const r of registros) {
    if (r.exercicioId !== e.exercicioId || r.data < recordesDoPacote.ate || r.data > data) continue;
    if (r.data === data && r.planoVersaoId === versaoId && r.exercicioUid === e.uid) continue;
    const marca = marcaDoRegistro(r);
    if (marca?.perfilId === perfilId) maior = Math.max(maior, marca?.carga ?? 0);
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
