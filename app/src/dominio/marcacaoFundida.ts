import type { MarcacaoDoDia } from '../api/tipos';
import type { MarcacaoDoDiaLocal } from '../offline/repositorioLocal';

/**
 * A marcação que a tela usa: a do servidor e a do aparelho; no mesmo dia, a do aparelho ganha (é a mais recente e ainda pode
 * estar na fila). Diferente da água, o dia que FALHOU continua valendo: é o que o aluno marcou e a tela não pode "desmarcar" sozinha.
 * Dia sem registro não entra no mapa (quem lê devolve vazio).
 */
export function fundirMarcacoes(
  locais: readonly Pick<MarcacaoDoDiaLocal, 'data' | 'refeicoesMarcadas' | 'refeicoes'>[],
  doServidor: readonly MarcacaoDoDia[],
): Map<string, MarcacaoDoDia> {
  const porDia = new Map<string, MarcacaoDoDia>();
  for (const d of doServidor) porDia.set(d.data, { data: d.data, refeicoesMarcadas: d.refeicoesMarcadas, refeicoes: d.refeicoes });
  for (const d of locais) porDia.set(d.data, { data: d.data, refeicoesMarcadas: d.refeicoesMarcadas, refeicoes: d.refeicoes });
  return porDia;
}

/** O dia pedido, ou o dia vazio (nada marcado) quando não há registro. */
export const diaFundido = (mapa: ReadonlyMap<string, MarcacaoDoDia>, data: string): MarcacaoDoDia =>
  mapa.get(data) ?? { data, refeicoesMarcadas: [], refeicoes: [] };
