import type { PedidoDoCardio, RegistroCardio, TipoDeRegistroDeCardio } from '../api/tipos';
import { tempoCurto } from './cardio';
import { tempoDoCardio } from './cartaoDoCardio';
import { domingoDaSemana, segundaDaSemana } from './formatos';
import { distanciaDoRegistro, ritmoDoRegistro, TIPOS_DE_REGISTRO } from './registroDeCardio';

/**
 * Evolução do cardio (docs/planos/cardio-evolucao.md): totais, séries dos gráficos, recordes e o pedido x feito. Tudo é
 * calculado dos registros (do plano e avulsos), nada é gravado; removido nunca conta.
 */

/** `de` de quem quer o histórico inteiro (`cardiosDoAluno(DESDE_SEMPRE, hoje)`): a API recusa registro anterior a 2000. */
export const DESDE_SEMPRE = '2000-01-01';

export type RegistroDaEvolucao = Pick<RegistroCardio, 'data' | 'tipo' | 'duracaoSeg' | 'distanciaM' | 'removido'>;

export interface TotalDoCardio {
  tipo: TipoDeRegistroDeCardio;
  rotulo: string;
  registros: number;
  minutos: number;
  /** Nulo quando nenhum registro do tipo tem distância; para a tela, `distanciaDoRegistro(tipo, distanciaM)`. */
  distanciaM: number | null;
}

/** Na ordem de `TIPOS_DE_REGISTRO`, só os tipos com registro. */
function porTipo(registros: readonly RegistroDaEvolucao[]) {
  return TIPOS_DE_REGISTRO.map(({ codigo, rotulo }) => ({ tipo: codigo, rotulo, itens: registros.filter((r) => !r.removido && r.tipo === codigo) }))
    .filter((g) => g.itens.length > 0);
}

/** Para escolher o tipo dos gráficos e dos recordes. */
export const tiposRegistrados = (registros: readonly RegistroDaEvolucao[]) => porTipo(registros).map(({ tipo, rotulo }) => ({ tipo, rotulo }));

function somar(registros: readonly RegistroDaEvolucao[]): TotalDoCardio[] {
  return porTipo(registros).map(({ tipo, rotulo, itens }) => ({
    tipo,
    rotulo,
    registros: itens.length,
    minutos: Math.round(itens.reduce((t, r) => t + r.duracaoSeg, 0) / 60),
    distanciaM: itens.reduce((t, r) => t + (r.distanciaM ?? 0), 0) || null,
  }));
}

/** A semana (segunda a domingo) e o mês de `hoje`. */
export function totaisDoCardio(registros: readonly RegistroDaEvolucao[], hoje: string): { semana: TotalDoCardio[]; mes: TotalDoCardio[] } {
  const de = segundaDaSemana(hoje);
  const ate = domingoDaSemana(hoje);
  return {
    semana: somar(registros.filter((r) => r.data >= de && r.data <= ate)),
    mes: somar(registros.filter((r) => r.data.slice(0, 7) === hoje.slice(0, 7))),
  };
}

/** "Velocidade média" (bike e outro), "Ritmo médio" ou nulo no tipo que não mostra ritmo (elíptico e escada). */
export function rotuloDoRitmo(tipo: TipoDeRegistroDeCardio): 'Ritmo médio' | 'Velocidade média' | null {
  const exemplo = ritmoDoRegistro(tipo, 3600, 1000);
  if (!exemplo) return null;
  return exemplo.endsWith('km/h') ? 'Velocidade média' : 'Ritmo médio';
}

/** Metros por segundo, para comparar e desenhar (maior = melhor, em todos os tipos); nulo sem ritmo. */
const velocidadeDe = (r: RegistroDaEvolucao): number | null =>
  r.distanciaM && r.duracaoSeg && rotuloDoRitmo(r.tipo) ? r.distanciaM / r.duracaoSeg : null;

export interface PontoDoCardio {
  data: string;
  distanciaM: number | null;
  velocidade: number | null;
  /** O rótulo do ponto ("6:00 min/km"); nulo sem velocidade. */
  ritmo: string | null;
}

/** Um ponto por registro do tipo, do mais antigo ao mais novo. */
export function serieDoCardio(registros: readonly RegistroDaEvolucao[], tipo: TipoDeRegistroDeCardio): PontoDoCardio[] {
  return registros
    .filter((r) => !r.removido && r.tipo === tipo)
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((r) => {
      const velocidade = velocidadeDe(r);
      return { data: r.data, distanciaM: r.distanciaM ?? null, velocidade, ritmo: velocidade ? ritmoDoRegistro(tipo, r.duracaoSeg, r.distanciaM) : null };
    });
}

export interface Recorde {
  data: string;
  /** Pronto para a tela: "10,2 km", "1:05:00" ou "5:30 min/km". */
  texto: string;
}

export interface RecordesDoCardio {
  maiorDistancia: Recorde | null;
  maiorTempo: Recorde | null;
  /** Melhor ritmo (ou velocidade) médio entre os registros a partir de 1, 5 e 10 km; só as faixas alcançadas. */
  melhorRitmo: (Recorde & { aPartirDeKm: 1 | 5 | 10 })[];
}

/** Empate fica com o mais antigo. */
export function recordesDoCardio(registros: readonly RegistroDaEvolucao[], tipo: TipoDeRegistroDeCardio): RecordesDoCardio {
  const doTipo = registros.filter((r) => !r.removido && r.tipo === tipo).sort((a, b) => a.data.localeCompare(b.data));
  const maior = (itens: readonly RegistroDaEvolucao[], valor: (r: RegistroDaEvolucao) => number) =>
    itens.reduce<RegistroDaEvolucao | null>((m, r) => (valor(r) > (m ? valor(m) : 0) ? r : m), null);
  const distancia = maior(doTipo, (r) => r.distanciaM ?? 0);
  const tempo = maior(doTipo, (r) => r.duracaoSeg);
  return {
    maiorDistancia: distancia && { data: distancia.data, texto: distanciaDoRegistro(tipo, distancia.distanciaM) },
    maiorTempo: tempo && { data: tempo.data, texto: tempoDoCardio(tempo.duracaoSeg) },
    melhorRitmo: ([1, 5, 10] as const).flatMap((aPartirDeKm) => {
      const r = maior(doTipo.filter((x) => (x.distanciaM ?? 0) >= aPartirDeKm * 1000), (x) => velocidadeDe(x) ?? 0);
      return r ? [{ aPartirDeKm, data: r.data, texto: ritmoDoRegistro(tipo, r.duracaoSeg, r.distanciaM)! }] : [];
    }),
  };
}

export const FEITO_SEM_TEMPO = 'Feito, sem tempo informado';

/**
 * D6: "Pedido 40 min · Feito 31 min", ou em distância se o plano pediu e o registro a tem. Sem registro (série só com ✓, o
 * chamador confere o ✓): "Feito, sem tempo informado". Sem pedido (avulso): nulo. Sem nota, cor nem opinião.
 */
export function textoPedidoXFeito(pedido: PedidoDoCardio | null | undefined, feito: RegistroDaEvolucao | null | undefined): string | null {
  if (!feito || feito.removido) return FEITO_SEM_TEMPO;
  if (!pedido) return null;
  const { duracaoSeg, distanciaM } = pedido;
  if (distanciaM && feito.distanciaM) {
    return `Pedido ${distanciaDoRegistro(feito.tipo, distanciaM)} · Feito ${distanciaDoRegistro(feito.tipo, feito.distanciaM)}`;
  }
  const pedida = duracaoSeg ? tempoCurto(duracaoSeg) : distanciaM ? distanciaDoRegistro(feito.tipo, distanciaM) : null;
  return pedida && `Pedido ${pedida} · Feito ${tempoCurto(feito.duracaoSeg)}`;
}
