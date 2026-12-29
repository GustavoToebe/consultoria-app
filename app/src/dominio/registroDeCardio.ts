import type { RegistroCardio, TipoDeRegistroDeCardio } from '../api/tipos';
import { segundosDoTexto, TIPOS_DE_CARDIO } from './cardio';
import { textoDoTempo } from './descanso';
import { numeroDaTela, numeroParaTela, SEM_DADO, somarDias } from './formatos';
import type { Problemas } from './validacaoDeSerie';

/**
 * Registro do que o aluno fez no cardio (docs/planos/cardio-registro-e-imagem.md). Grava segundos e metros inteiros;
 * ritmo e velocidade são sempre calculados e nada é estimado. O servidor repete os limites e as mensagens.
 */

/**
 * Trava de privacidade (D15): batimento médio e calorias só entram na tela e no envio com o texto do aviso de
 * privacidade aprovado pelo dono e publicado. Só então vira `true`.
 */
export const BATIMENTO_E_CALORIAS_LIBERADOS: boolean = false;

export const TIPOS_DE_REGISTRO: readonly { codigo: TipoDeRegistroDeCardio; rotulo: string }[] = [
  ...TIPOS_DE_CARDIO.slice(0, 6),
  { codigo: 'CAMINHADA', rotulo: 'Caminhada' },
  ...TIPOS_DE_CARDIO.slice(6),
];

export type CampoDoCardio = 'duracao' | 'distancia' | 'inclinacao' | 'nivel' | 'andares' | 'batimentoMedio' | 'calorias' | 'esforco';
export type CamposDigitados = Partial<Record<CampoDoCardio, string>>;

type UnidadeDoRitmo = 'MIN_KM' | 'KM_H' | 'POR_500_M' | 'POR_100_M';
interface RegraDoTipo {
  /** Nulo = não mostra ritmo. */
  ritmo: UnidadeDoRitmo | null;
  /** Unidade em que a distância é digitada e lida; nulo = o tipo não tem distância. */
  distancia: 'km' | 'm' | null;
  /** Velocidade média plausível (km/h); acima disso a distância está errada. */
  maximoKmH: number;
  extras: readonly ('inclinacao' | 'nivel' | 'andares')[];
}

const REGRAS: Record<TipoDeRegistroDeCardio, RegraDoTipo> = {
  ESTEIRA: { ritmo: 'MIN_KM', distancia: 'km', maximoKmH: 30, extras: ['inclinacao'] },
  BIKE: { ritmo: 'KM_H', distancia: 'km', maximoKmH: 80, extras: ['nivel'] },
  ELIPTICO: { ritmo: null, distancia: 'km', maximoKmH: 40, extras: ['nivel'] },
  ESCADA: { ritmo: null, distancia: null, maximoKmH: 0, extras: ['andares', 'nivel'] },
  REMO: { ritmo: 'POR_500_M', distancia: 'm', maximoKmH: 25, extras: ['nivel'] },
  CORRIDA_AO_AR_LIVRE: { ritmo: 'MIN_KM', distancia: 'km', maximoKmH: 30, extras: [] },
  CAMINHADA: { ritmo: 'MIN_KM', distancia: 'km', maximoKmH: 30, extras: [] },
  NATACAO: { ritmo: 'POR_100_M', distancia: 'm', maximoKmH: 10, extras: [] },
  OUTRO: { ritmo: 'KM_H', distancia: 'km', maximoKmH: 80, extras: ['inclinacao', 'nivel'] },
};

export const unidadeDaDistancia = (tipo: TipoDeRegistroDeCardio): 'km' | 'm' | null => REGRAS[tipo].distancia;

/** Os campos do resumo, na ordem da tela; só o tempo é obrigatório. */
export function camposDoTipo(tipo: TipoDeRegistroDeCardio, sensiveis = BATIMENTO_E_CALORIAS_LIBERADOS): CampoDoCardio[] {
  const r = REGRAS[tipo];
  return [
    'duracao',
    ...(r.distancia ? ['distancia' as const] : []),
    ...r.extras,
    ...(sensiveis ? ['batimentoMedio' as const, 'calorias' as const] : []),
    'esforco',
  ];
}

/** "7:41" ou "1:05:00". */
export function tempoDoCardio(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return s < 3600 ? textoDoTempo(s) : `${Math.floor(s / 3600)}:${textoDoTempo(s % 3600).padStart(5, '0')}`;
}

const PARCIAIS = { MIN_KM: [1000, 'min/km'], POR_500_M: [500, '/500 m'], POR_100_M: [100, '/100 m'] } as const;

/** "6:00 min/km","24,5 km/h", "2:05 /500 m"; sem distância "—"; nulo no tipo que não mostra ritmo. */
export function ritmoDoRegistro(tipo: TipoDeRegistroDeCardio, duracaoSeg: number, distanciaM: number | null | undefined): string | null {
  const unidade = REGRAS[tipo].ritmo;
  if (!unidade) return null;
  if (!distanciaM || !duracaoSeg) return SEM_DADO;
  if (unidade === 'KM_H') return `${numeroParaTela((distanciaM * 3.6) / duracaoSeg, 1)} km/h`;
  const [metros, sufixo] = PARCIAIS[unidade];
  return `${textoDoTempo((duracaoSeg * metros) / distanciaM)} ${sufixo}`;
}

/** "5,23 km" ou "1500 m" (remo e natação); sem distância "—". */
export function distanciaDoRegistro(tipo: TipoDeRegistroDeCardio, distanciaM: number | null | undefined): string {
  if (!distanciaM) return SEM_DADO;
  return REGRAS[tipo].distancia === 'm' ? `${distanciaM} m` : `${numeroParaTela(distanciaM / 1000)} km`;
}

/** "40" (minutos), "40:00", "1:05:00", "90 s", "1 min 30 s"; ilegível ou vazio = nulo. */
function segundosDoTempo(texto: string): number | null {
  const h = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(texto.trim());
  return h ? Number(h[1]) * 3600 + Number(h[2]) * 60 + Number(h[3]) : segundosDoTexto(texto, 'min');
}

/** Em metros o ponto é de milhar ("1.500" = 1500), nunca decimal. */
function metrosDoTexto(texto: string, unidade: 'km' | 'm'): number | undefined {
  if (unidade === 'm') return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(texto) ? Number(texto.replace(/\./g, '')) : undefined;
  const km = numeroDaTela(texto);
  return km == null ? undefined : Math.round(km * 1000);
}

/** Os campos numéricos opcionais: limite, casas decimais e a mensagem (que nunca repete o que foi digitado). */
const NUMEROS = {
  inclinacao: { min: -10, max: 40, casas: 1, mensagem: 'Inclinação de -10% a 40%.' },
  nivel: { min: 0, max: 999, casas: 1, mensagem: 'Nível de 0 a 999.' },
  andares: { min: 1, max: 2000, casas: 0, mensagem: 'Andares de 1 a 2000.' },
  batimentoMedio: { min: 30, max: 240, casas: 0, mensagem: 'Batimento médio de 30 a 240.' },
  calorias: { min: 1, max: 10000, casas: 0, mensagem: 'Calorias de 1 a 10000.' },
  esforco: { min: 0, max: 10, casas: 0, mensagem: 'Esforço de 0 a 10.' },
} as const;

export type ValoresDoCardio = Pick<RegistroCardio, 'duracaoSeg' | 'distanciaM' | 'inclinacao' | 'nivel' | 'andares' | 'batimentoMedio' | 'calorias' | 'esforco'>;

/**
 * Lê o resumo digitado. Com erro, `valores` é nulo e `erros` vem por campo. Só lê os campos de `camposDoTipo`: o que
 * sobrou de outro tipo, ou batimento e calorias com a trava, sai nulo.
 */
export function lerCampos(
  tipo: TipoDeRegistroDeCardio,
  textos: CamposDigitados,
  sensiveis = BATIMENTO_E_CALORIAS_LIBERADOS,
): { valores: ValoresDoCardio | null; erros: Problemas } {
  const erros: Problemas = {};
  const campos = camposDoTipo(tipo, sensiveis);
  const texto = (campo: CampoDoCardio) => (campos.includes(campo) ? (textos[campo]?.trim() ?? '') : '');

  const tempo = texto('duracao');
  const duracaoSeg = segundosDoTempo(tempo);
  if (!tempo) erros.duracao = 'Informe o tempo.';
  else if (duracaoSeg == null) erros.duracao = 'Confira o tempo.';
  else if (duracaoSeg < TEMPO.min || duracaoSeg > TEMPO.max) erros.duracao = 'O tempo precisa ficar entre 10 segundos e 10 horas.';

  let distanciaM: number | null = null;
  const distancia = texto('distancia');
  const regra = REGRAS[tipo];
  if (distancia && regra.distancia) {
    const m = metrosDoTexto(distancia, regra.distancia);
    if (m == null) erros.distancia = 'Confira a distância.';
    else if (m < 1 || m > 500000) erros.distancia = 'Confira a distância: até 500 km.';
    // Só com inteiros, para o limite exato passar (m/s × 3,6 erra na última casa).
    else if (!erros.duracao && m * 3600 > regra.maximoKmH * 1000 * duracaoSeg!) erros.distancia = 'A distância não combina com o tempo. Confira.';
    else distanciaM = m;
  }

  const numero = (campo: keyof typeof NUMEROS): number | null => {
    const digitado = texto(campo);
    if (!digitado) return null;
    const { min, max, casas, mensagem } = NUMEROS[campo];
    const n = numeroDaTela(digitado, casas === 0);
    const v = n == null ? null : Math.round(n * 10 ** casas) / 10 ** casas;
    if (v == null || v < min || v > max) {
      erros[campo] = mensagem;
      return null;
    }
    return v;
  };
  const valores = {
    distanciaM,
    inclinacao: numero('inclinacao'),
    nivel: numero('nivel'),
    andares: numero('andares'),
    batimentoMedio: numero('batimentoMedio'),
    calorias: numero('calorias'),
    esforco: numero('esforco'),
  };
  return Object.keys(erros).length ? { valores: null, erros } : { valores: { duracaoSeg: duracaoSeg!, ...valores }, erros };
}

/** O caminho de volta, para corrigir um registro ou abrir o resumo com o tempo do cronômetro, sem perder metro nem segundo. */
export function textosDoRegistro(tipo: TipoDeRegistroDeCardio, r: Partial<ValoresDoCardio>): CamposDigitados {
  const t: CamposDigitados = {};
  if (r.duracaoSeg != null) t.duracao = tempoDoCardio(r.duracaoSeg);
  if (r.distanciaM != null) t.distancia = REGRAS[tipo].distancia === 'm' ? String(r.distanciaM) : numeroParaTela(r.distanciaM / 1000, 3);
  for (const campo of Object.keys(NUMEROS) as (keyof typeof NUMEROS)[]) {
    const v = r[campo];
    if (v != null) t[campo] = numeroParaTela(v, 1);
  }
  return t;
}

const TEMPO = { min: 10, max: 36000, passo: 60 };
/** Metros por toque: 0,1 km ou, no remo e na natação, 50 m. */
const PASSO_DA_DISTANCIA = { km: 100, m: 50 };
const PASSOS = { inclinacao: 0.5, nivel: 1, andares: 1 };

/**
 * "−" e "+" do resumo: soma um passo ao que está escrito, sem arredondar o resto (31:42 vira 32:42). Vazio parte de zero e só
 * o "+" preenche. Chegar a zero (distância, andares) esvazia; passar do limite ou texto ilegível não muda nada.
 */
export function ajustarCampo(tipo: TipoDeRegistroDeCardio, campo: Exclude<CampoDoCardio, 'esforco' | 'batimentoMedio' | 'calorias'>, texto: string, sentido: 1 | -1): string {
  const vazio = !texto.trim();
  if (vazio && sentido < 0) return texto;
  if (campo === 'duracao') {
    const atual = vazio ? 0 : segundosDoTempo(texto);
    const novo = atual == null ? null : atual + sentido * TEMPO.passo;
    return novo == null || novo < TEMPO.min || novo > TEMPO.max ? texto : tempoDoCardio(novo);
  }
  if (campo === 'distancia') {
    const unidade = REGRAS[tipo].distancia;
    const atual = !unidade ? undefined : vazio ? 0 : metrosDoTexto(texto.trim(), unidade);
    if (!unidade || atual == null) return texto;
    const novo = atual + sentido * PASSO_DA_DISTANCIA[unidade];
    if (novo > 500000) return texto;
    return novo <= 0 ? '' : textosDoRegistro(tipo, { distanciaM: novo }).distancia!;
  }
  const { min, max, casas } = NUMEROS[campo];
  const atual = vazio ? 0 : numeroDaTela(texto, casas === 0);
  if (atual == null) return texto;
  const novo = Math.round((atual + sentido * PASSOS[campo]) * 10) / 10;
  if (campo === 'andares' && novo < min) return '';
  return novo < min || novo > max ? texto : numeroParaTela(novo, casas);
}

const DIAS_PARA_TRAS = 60;

/**
 * A data do registro, com as mensagens do servidor (`SincronizacaoService`). `hoje` é o dia em Brasília
 * (`hojeEmBrasilia()` de `agendaPresencial`).
 */
export function erroDaData(data: string, hoje: string): string | null {
  if (data < somarDias(hoje, -DIAS_PARA_TRAS)) return `Data fora do período aceito (até ${DIAS_PARA_TRAS} dias para trás).`;
  if (data > hoje) return 'Data no futuro: o treino só pode ser registrado até hoje. Atualize o app e abra o treino de hoje.';
  return null;
}

type Vinculo = Pick<RegistroCardio, 'planoVersaoId' | 'sessaoUid' | 'exercicioUid' | 'serieUid'>;
const partesDoVinculo = (r: Vinculo) => [r.planoVersaoId, r.sessaoUid, r.exercicioUid, r.serieUid].filter(Boolean).length;

/** Do plano = os quatro; avulso = nenhum. É o que separa "do plano" de "por conta própria". */
export const ehDoPlano = (r: Vinculo): boolean => partesDoVinculo(r) === 4;
export const vinculoValido = (r: Vinculo): boolean => partesDoVinculo(r) === 0 || ehDoPlano(r);

/** Identidade para juntar aparelho e servidor: do plano, um por série e dia; avulso, o `id` (vários no dia). */
export const chaveDoCardio = (r: Vinculo & Pick<RegistroCardio, 'id' | 'data'>): string =>
  ehDoPlano(r) ? `${r.planoVersaoId}|${r.serieUid}|${r.data}` : r.id;
