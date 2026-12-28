import type { Configuracao, ExercicioPlano, RegistroCardio, TipoDeCardio, TipoDeRegistroDeCardio } from '../api/tipos';
import { diaDaSemana } from './agenda';
import { numerosDoCartao } from './cartaoDoTreino';
import { textoDoTempo } from './descanso';
import { dataCurta } from './formatos';
import { distanciaDoRegistro, ritmoDoRegistro, TIPOS_DE_REGISTRO, unidadeDaDistancia } from './registroDeCardio';
import { serieMarcada } from './totaisDoTreino';
import { seriesMarcadas, volumeDaSessao, type RegistroDoVolume } from './treinoAoVivo';
import type { UnidadeDeCarga } from './unidadeDeCarga';

/**
 * O que a imagem do cardio mostra, nos layouts "Cardio" e "Hoje teve" (docs/planos/cardio-registro-e-imagem.md). Dado de
 * saúde (batimento, calorias e esforço) não entra: a entrada não o declara e a saída é montada campo a campo (D11).
 */

export type RegistroDaImagem = Pick<RegistroCardio, 'data' | 'tipo' | 'duracaoSeg' | 'distanciaM' | 'removido' | 'planoVersaoId' | 'serieUid'>;

export interface NumeroDoCardio {
  rotulo: 'Distância' | 'Tempo' | 'Ritmo' | 'Velocidade';
  valor: string;
}

export interface ImagemDoCardio {
  /** Escolhe o ícone. */
  tipo: TipoDeRegistroDeCardio;
  nome: string;
  /** "Segunda · 21/12". */
  linhaDoDia: string;
  /** O número grande: a distância; sem ela, o tempo. */
  destaque: NumeroDoCardio;
  /** Embaixo: tempo e ritmo ou velocidade; vazio sem distância. */
  detalhes: NumeroDoCardio[];
}

/** "40:00" e, de uma hora em diante, "1:05:00". */
export function tempoDoCardio(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return s < 3600 ? textoDoTempo(s) : `${Math.floor(s / 3600)}:${textoDoTempo(s % 3600).padStart(5, '0')}`;
}

/** "Segunda · 21/12". */
export const linhaDoDia = (data: string): string => `${diaDaSemana(data).replace('-feira', '')} · ${dataCurta(data)}`;

/** "Outro" não diz nada numa imagem. */
const nomeDoCardio = (tipo: TipoDeRegistroDeCardio) => (tipo === 'OUTRO' ? 'Cardio' : TIPOS_DE_REGISTRO.find((t) => t.codigo === tipo)!.rotulo);

/** Só o que existe: nunca "—". Elíptico não tem ritmo; escada não tem distância. */
function numerosDoCardio(r: RegistroDaImagem): NumeroDoCardio[] {
  const tempo: NumeroDoCardio = { rotulo: 'Tempo', valor: tempoDoCardio(r.duracaoSeg) };
  if (!r.distanciaM || !unidadeDaDistancia(r.tipo)) return [tempo];
  const ritmo = ritmoDoRegistro(r.tipo, r.duracaoSeg, r.distanciaM);
  return [
    { rotulo: 'Distância', valor: distanciaDoRegistro(r.tipo, r.distanciaM) },
    tempo,
    ...(ritmo ? [{ rotulo: ritmo.endsWith('km/h') ? 'Velocidade' : 'Ritmo', valor: ritmo } as const] : []),
  ];
}

/** Layout "Cardio": um registro. Sem registro (ou removido), nulo. */
export function imagemDoCardio(r: RegistroDaImagem | null | undefined): ImagemDoCardio | null {
  if (!r || r.removido) return null;
  const [destaque, ...detalhes] = numerosDoCardio(r);
  return { tipo: r.tipo, nome: nomeDoCardio(r.tipo), linhaDoDia: linhaDoDia(r.data), destaque: destaque!, detalhes };
}

// ---- Hoje teve ----

/** Uma sessão do plano aberta na data. */
export interface TreinoDaImagem {
  planoVersaoId: string;
  nome: string;
  duracaoSegundos: number | null;
  /** Como valeram no dia (`dia.diaDe`), com os de cardio. */
  exercicios: readonly ExercicioPlano[];
  registroDe: (serieUid: string) => RegistroDoVolume | undefined;
  metodologia: Configuracao | null | undefined;
}

export interface LinhaDoHoje {
  /** Escolhe o ícone. */
  tipo: TipoDeRegistroDeCardio | 'FORCA';
  nome: string;
  /** "52 min · 2.930 kg · 6 séries", "5,23 km · 30:00 · 5:44 min/km" ou "feito". */
  texto: string;
}

const FEITO = 'feito';

/**
 * Layout "Hoje teve": os treinos de força (com série marcada fora do cardio), os cardios registrados na data e, por
 * último, o cardio do plano só com ✓ (um por exercício). O ✓ de série que já tem registro não repete (D14).
 */
export function linhasDoHoje(p: {
  data: string;
  treinos: readonly TreinoDaImagem[];
  /** Os do aluno (`aluno.cardios`); só entram os da data, sem os removidos. */
  cardios: readonly RegistroDaImagem[];
  /** `pacote.pacote.tiposDeCardio`, só para o ícone do cardio sem registro. */
  tiposDeCardio?: Record<string, TipoDeCardio>;
  unidade: UnidadeDeCarga;
}): LinhaDoHoje[] {
  const doDia = p.cardios.filter((r) => r.data === p.data && !r.removido);
  const registrados = new Set(doDia.map((r) => `${r.planoVersaoId}|${r.serieUid}`));
  const forca = p.treinos.flatMap((t): LinhaDoHoje[] => {
    const exercicios = t.exercicios.filter((e) => e.modalidade !== 'CARDIO');
    if (!exercicios.some((e) => e.series.some((s) => serieMarcada(t.registroDe(s.uid))))) return [];
    const sessao = { exercicios };
    const numeros = numerosDoCartao({
      duracaoSegundos: t.duracaoSegundos,
      volume: volumeDaSessao(sessao, t.registroDe, t.metodologia),
      series: seriesMarcadas(sessao, t.registroDe, t.metodologia),
      unidade: p.unidade,
    });
    return [{ tipo: 'FORCA', nome: t.nome, texto: numeros.map((n) => (n.rotulo === 'Séries' ? n.falado : n.valor)).join(' · ') || FEITO }];
  });
  const registros = doDia.map((r): LinhaDoHoje => ({ tipo: r.tipo, nome: nomeDoCardio(r.tipo), texto: numerosDoCardio(r).map((n) => n.valor).join(' · ') }));
  const soComCheck = p.treinos.flatMap((t) =>
    t.exercicios
      .filter((e) => e.modalidade === 'CARDIO' && e.series.some((s) => serieMarcada(t.registroDe(s.uid)) && !registrados.has(`${t.planoVersaoId}|${s.uid}`)))
      .map((e): LinhaDoHoje => ({ tipo: (e.exercicioId && p.tiposDeCardio?.[e.exercicioId]) || 'OUTRO', nome: e.nome, texto: FEITO })),
  );
  return [...forca, ...registros, ...soComCheck];
}

export const MAXIMO_NO_HOJE = 6;

/** `maximo`: menos, se não couber no formato (o desenho decide, como na lista do treino). */
export function recorteDoHoje(linhas: readonly LinhaDoHoje[], maximo = MAXIMO_NO_HOJE): { linhas: LinhaDoHoje[]; mais: string | null } {
  const resto = linhas.length - maximo;
  return { linhas: linhas.slice(0, maximo), mais: resto > 0 ? `+ ${resto} ${resto === 1 ? 'atividade' : 'atividades'}` : null };
}

/** A imagem pode ser de um dia passado (até 60 dias): aí não diz "Hoje". */
export const tituloDoHoje = (data: string, hoje: string): string => (data === hoje ? 'Hoje teve' : 'Neste dia teve');
