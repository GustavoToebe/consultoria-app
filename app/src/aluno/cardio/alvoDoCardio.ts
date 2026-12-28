import type { Cardio, TipoDeRegistroDeCardio } from '../../api/tipos';
import { tempoDoCardio } from '../../dominio/cartaoDoCardio';
import { fasesDoBloco, relogioDoTimer, segundosFeitos, tempoTotalDoBloco } from '../../dominio/cardio';
import { dataParaTela } from '../../dominio/formatos';
import { distanciaDoRegistro, ehDoPlano, ritmoDoRegistro, textosDoRegistro, TIPOS_DE_REGISTRO, type CamposDigitados } from '../../dominio/registroDeCardio';
import type { CardioEmAndamento, RegistroCardioLocal } from '../../offline/repositorioLocal';

/** Os quatro vínculos do cardio do plano (D2) e o exercício do catálogo. */
export interface VinculoDoCardio { planoVersaoId: string; sessaoUid: string; exercicioUid: string; serieUid: string; exercicioId: string | null }

/** O que o resumo abre: cardio novo, registro a corrigir, o cronômetro que parou ou o bloco do plano digitado à mão. */
export interface AlvoDoCardio {
  titulo: string;
  /** O id que o cardio ainda sem registro vai ter (o do cronômetro). */
  id?: string;
  data: string;
  /** Só no cardio por conta própria digitado: a data do plano é a da sessão e a do cronômetro, a do começo (D8). */
  dataEditavel: boolean;
  tipo: TipoDeRegistroDeCardio | null;
  textos: CamposDigitados;
  vinculo: VinculoDoCardio | null;
  registro: RegistroCardioLocal | null;
  /** O que o treinador pediu: aparece como sugestão, nunca preenchido (D6). */
  pedido: Cardio | null;
  /** Veio do cronômetro: salvar o encerra. */
  doCronometro: boolean;
}

export const rotuloDoTipo = (tipo: TipoDeRegistroDeCardio | null | undefined): string =>
  TIPOS_DE_REGISTRO.find((t) => t.codigo === tipo)?.rotulo ?? 'Cardio';

/** "40:00 · 5,2 km · 7:41 min/km · Esforço 6": só o que foi registrado; a linha quebra entre as partes, nunca antes da unidade. */
export function linhaDoCardio(r: Pick<RegistroCardioLocal, 'tipo' | 'duracaoSeg' | 'distanciaM' | 'esforco'>): string {
  return [
    tempoDoCardio(r.duracaoSeg),
    r.distanciaM ? distanciaDoRegistro(r.tipo, r.distanciaM) : null,
    r.distanciaM ? ritmoDoRegistro(r.tipo, r.duracaoSeg, r.distanciaM) : null,
    r.esforco != null ? `Esforço ${r.esforco}` : null,
  ].filter((p) => p !== null).map((p) => p.replaceAll(' ', '\u00a0')).join(' · ');
}

const fasesDe = (e: Pick<CardioEmAndamento, 'cardio'>) => {
  const fases = e.cardio ? fasesDoBloco(e.cardio) : [];
  return fases.length ? fases : undefined;
};

/** Segundos feitos no cronômetro: sem as pausas e sem as fases puladas. */
export const segundosDoAndamento = (e: CardioEmAndamento, agora: number): number => segundosFeitos(e.timer, agora, fasesDe(e));

/** O intervalado chegou ao fim da última fase; o contínuo só acaba quando o aluno finaliza. */
export function chegouAoFim(e: CardioEmAndamento, agora: number): boolean {
  const fases = fasesDe(e);
  return !!fases && relogioDoTimer(e.timer, fases, agora).terminado;
}

/** O cronômetro é deste bloco, nesta data. */
export const ehDoBloco = (e: CardioEmAndamento | null, v: VinculoDoCardio, data: string): e is CardioEmAndamento =>
  !!e && e.planoVersaoId === v.planoVersaoId && e.serieUid === v.serieUid && e.data === data;

export const CAMINHO_REGISTRAR = '/aluno/cardio/registrar';
/** "Fazer agora" da mesma tela: o cronômetro. */
export const CAMINHO_DO_CRONOMETRO = `${CAMINHO_REGISTRAR}?modo=agora`;

/** A imagem para compartilhar: abre neste cardio; o "Hoje teve" usa a data dele. */
export const caminhoDaImagem = (r: { id: string; data: string }) => `/aluno/cardio/imagem?data=${r.data}&id=${r.id}` as '/aluno';

const NADA = { textos: {}, vinculo: null, registro: null, pedido: null, doCronometro: false } as const;

const vinculoDe = (r: { planoVersaoId?: string | null; sessaoUid?: string | null; exercicioUid?: string | null; serieUid?: string | null; exercicioId?: string | null }): VinculoDoCardio | null =>
  r.planoVersaoId && r.sessaoUid && r.exercicioUid && r.serieUid
    ? { planoVersaoId: r.planoVersaoId, sessaoUid: r.sessaoUid, exercicioUid: r.exercicioUid, serieUid: r.serieUid, exercicioId: r.exercicioId ?? null }
    : null;

export const alvoNovo = (hoje: string): AlvoDoCardio => ({ ...NADA, titulo: 'Registrar cardio', data: hoje, dataEditavel: true, tipo: null });

export const alvoDoBloco = (vinculo: VinculoDoCardio, data: string, tipo: TipoDeRegistroDeCardio | null, pedido: Cardio | null): AlvoDoCardio =>
  ({ ...NADA, titulo: 'Registrar cardio', data, dataEditavel: false, tipo, vinculo, pedido });

export const alvoDoRegistro = (r: RegistroCardioLocal, pedido: Cardio | null = null): AlvoDoCardio => ({
  ...NADA, titulo: 'Editar cardio', data: r.data, dataEditavel: !ehDoPlano(r), tipo: r.tipo, textos: textosDoRegistro(r.tipo, r), vinculo: vinculoDe(r), registro: r, pedido,
});

export const alvoDoAndamento = (e: CardioEmAndamento, agora: number): AlvoDoCardio => ({
  ...NADA, titulo: 'Resumo do cardio', id: e.id, data: e.data, dataEditavel: false, tipo: e.tipo,
  textos: textosDoRegistro(e.tipo ?? 'OUTRO', { duracaoSeg: segundosDoAndamento(e, agora) }), vinculo: vinculoDe(e), pedido: e.cardio ?? null, doCronometro: true,
});

/** O que o treinador pediu, como texto do campo ("40:00") e da sugestão ("40 min"); sem pedido, nada. */
export function pedidoDosCampos(pedido: Cardio | null, tipo: TipoDeRegistroDeCardio | null): Partial<Record<'duracao' | 'distancia', { texto: string; campo: string }>> {
  if (!pedido) return {};
  const segundos = tempoTotalDoBloco(pedido);
  const metros = pedido.distanciaKm ? Math.round(pedido.distanciaKm * 1000) : null;
  const campos = textosDoRegistro(tipo ?? 'OUTRO', { duracaoSeg: segundos ?? undefined, distanciaM: metros });
  return {
    ...(segundos && campos.duracao ? { duracao: { texto: segundos % 60 ? campos.duracao : `${segundos / 60} min`, campo: campos.duracao } } : null),
    ...(metros && campos.distancia ? { distancia: { texto: distanciaDoRegistro(tipo ?? 'OUTRO', metros), campo: campos.distancia } } : null),
  };
}

/** "Do plano · 19/10/2026" ou "Por conta própria · 19/10/2026". */
export const origemEData = (r: { planoVersaoId?: string | null; data: string }): string => `${r.planoVersaoId ? 'Do plano' : 'Por conta própria'} · ${dataParaTela(r.data)}`;
