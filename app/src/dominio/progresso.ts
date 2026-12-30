import type { ProgressoPonto } from '../api/tipos';
import { dataCurta, SEM_DADO } from './formatos';
import { SEM_GRUPO, TEXTO_GRAFICOS_DESLIGADOS, TEXTO_GRAFICOS_DESLIGADOS_ALUNO, type PapelDoHistorico } from './relatorio';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Progresso por exercício: só reorganiza o que o aluno registrou. Sem porcentagem, recorde, tendência ou juízo de
 * melhora e piora; ausência de dado é "—", nunca zero.
 */

export interface PontoDoGrafico {
  data: string;
  carga: number;
}

export interface ResumoDoProgresso {
  /** Primeiro dia com carga; `null` quando só existe um (então só o "último" aparece). */
  primeiro: { data: string; carga: number } | null;
  ultimo: { data: string; carga: number; repeticoes: number | null } | null;
}

const porData = (a: ProgressoPonto, b: ProgressoPonto) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0);

/** Só as datas com carga registrada, da mais antiga para a mais recente. */
export function pontosDoGrafico(pontos: ProgressoPonto[]): PontoDoGrafico[] {
  return [...pontos]
    .sort(porData)
    .flatMap((p) => (p.maiorCargaTrabalho === null ? [] : [{ data: p.data, carga: p.maiorCargaTrabalho }]));
}

/** Primeiro e último dia com carga, mais as repetições do último. Sem carga em nenhum dia, os dois são `null`. */
export function resumoDoProgresso(pontos: ProgressoPonto[]): ResumoDoProgresso {
  const comCarga = [...pontos].sort(porData).filter((p) => p.maiorCargaTrabalho !== null);
  const ultimo = comCarga[comCarga.length - 1];
  if (!ultimo || ultimo.maiorCargaTrabalho === null) return { primeiro: null, ultimo: null };
  const primeiro = comCarga[0];
  return {
    primeiro: comCarga.length > 1 && primeiro.maiorCargaTrabalho !== null ? { data: primeiro.data, carga: primeiro.maiorCargaTrabalho } : null,
    ultimo: { data: ultimo.data, carga: ultimo.maiorCargaTrabalho, repeticoes: ultimo.repeticoes },
  };
}

/** "Primeiro: 40 kg em 04/09 · Último: 42,5 kg × 12 em 02/10"; com um registro só, apenas o "Último". */
export function textoDoResumo(r: ResumoDoProgresso, unidade: UnidadeDeCarga = 'kg'): string | null {
  if (!r.ultimo) return null;
  const ultimo = `Último: ${textoDaCarga(r.ultimo.carga, unidade)} × ${r.ultimo.repeticoes ?? SEM_DADO} em ${dataCurta(r.ultimo.data)}`;
  if (!r.primeiro) return ultimo;
  return `Primeiro: ${textoDaCarga(r.primeiro.carga, unidade)} em ${dataCurta(r.primeiro.data)} · ${ultimo}`;
}

/** Linhas da tabela: da data mais recente para a mais antiga; `limite` corta no começo (as mais recentes). */
export function linhasDaTabela(pontos: ProgressoPonto[], limite: number | null): ProgressoPonto[] {
  const recentes = [...pontos].sort(porData).reverse();
  return limite === null ? recentes : recentes.slice(0, limite);
}

/** O grupo das séries em que o aluno não disse a posição da alavanca de resistência. */
export const SEM_POSICAO = 'Sem posição informada';

/**
 * Cargas de aparelhos ou posições diferentes da alavanca não se comparam (`perfilId` é o grupo, `grupoDaMontagem`): com mais
 * de um nos registros, resumo, gráfico e tabela mostram um por vez (começa na do registro mais recente). `opcoes` vazio = nada a escolher, tudo como está.
 */
export function progressoDaPosicao(pontos: ProgressoPonto[], escolhida: string | null) {
  const chave = (p: ProgressoPonto) => p.perfilId ?? '';
  const opcoes: { valor: string; rotulo: string }[] = [];
  for (const p of [...pontos].sort(porData).reverse()) {
    if (opcoes.some((o) => o.valor === chave(p))) continue;
    opcoes.push({ valor: chave(p), rotulo: p.perfilId == null ? SEM_POSICAO : p.perfil ?? `Posição ${opcoes.length + 1}` });
  }
  const valor = opcoes.find((o) => o.valor === escolhida)?.valor ?? opcoes[0]?.valor ?? '';
  return { opcoes: opcoes.length > 1 ? opcoes : [], valor, pontos: pontos.filter((p) => chave(p) === valor) };
}

/** Grupos na ordem de `opcoesDeProgresso` (alfabética em pt-BR, "Sem grupo" por último); dentro deles, a ordem recebida. */
export function agruparPorGrupo<T extends { grupo: string }>(opcoes: T[]): { grupo: string; opcoes: T[] }[] {
  const mapa = new Map<string, T[]>();
  for (const o of opcoes) mapa.set(o.grupo, [...(mapa.get(o.grupo) ?? []), o]);
  return [...mapa.entries()]
    .sort(([a], [b]) => (a === SEM_GRUPO ? 1 : b === SEM_GRUPO ? -1 : a.localeCompare(b, 'pt-BR')))
    .map(([grupo, lista]) => ({ grupo, opcoes: lista }));
}

/**
 * Por que o gráfico não aparece (reunião de 29/10: com um registro só, o treinador achou que o gráfico tinha sumido).
 * Nulo quando o gráfico aparece ou não há registro nenhum. O texto dos gráficos desligados é o do histórico vazio
 * (`textoDoHistoricoVazio`), com o caminho das preferências de cada papel.
 */
export function avisoDoGrafico(registros: number, graficosLigados: boolean, papel: PapelDoHistorico = 'TREINADOR'): string | null {
  if (registros === 0) return null;
  if (!graficosLigados) return papel === 'ALUNO' ? TEXTO_GRAFICOS_DESLIGADOS_ALUNO : TEXTO_GRAFICOS_DESLIGADOS;
  if (registros < 2) return 'O gráfico aparece quando houver registros em pelo menos duas datas.';
  return null;
}
