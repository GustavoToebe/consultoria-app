import type { Configuracao, Serie } from '../api/tipos';
import { avaliarProgressaoDaWs } from './cargas';
import { textoDasPlacas } from './cargaEmPlacas';
import { papelDe } from './metodologia';
import { textoDaCarga, textoDoPasso, type UnidadeDeCarga } from './unidadeDeCarga';

const modo = (s: Serie) => s.carga?.modo ?? 'NENHUMA';

/** O que a regra de progressao precisa alem da serie: a carga digitada e o ultimo treino do exercicio. */
export interface ContextoDaProgressao {
  /** Carga (kg) da serie agora; nula = ainda sem carga. */
  carga: number | null;
  ultima: { carga: number | null; repeticoes: number | null } | null;
  /** Exercicio em placas: o aviso de evolucao fala em placas. */
  placasPesoKg?: number | null;
}

/**
 * Aviso ao registrar as repeticoes (D11 e N16). Na serie de trabalho (`CARGA_TRABALHO`, papel `TRABALHO`), a regra de
 * progressao da metodologia (`avaliarProgressaoDaWs`: atingir o topo, ultrapassar a faixa ou superar o volume) decide se o
 * proximo treino sobe 1 passo do arredondamento. Sem subir, mas com carga acima do ultimo treino e repeticoes no piso da
 * meta, o aviso e positivo ("Carga evoluida"). Nas outras series de trabalho e de pos-trabalho, passar de `repsMax`
 * continua "Passou de N repeticoes, o maximo da meta.". Sem aviso em AMRAP, cardio, tecnica, aquecimento, preparacao e
 * tipo que a metodologia nao conhece. Regra pura; funciona sem internet.
 */
export function avisoDeRepeticoes(
  serie: Serie,
  repeticoes: number | null,
  metodologia: Configuracao | null | undefined,
  arredondamentoKg = 0.5,
  unidade: UnidadeDeCarga = 'kg',
  contexto?: ContextoDaProgressao,
): string | null {
  if (repeticoes === null || serie.amrap || serie.cardio || serie.tecnica) return null;
  const papel = papelDe(metodologia, serie.tipo);
  const metaTopo = serie.repsMax ?? serie.repsMin;
  const metaPiso = serie.repsMin ?? serie.repsMax;
  if (modo(serie) === 'CARGA_TRABALHO' && papel === 'TRABALHO' && metaTopo != null) {
    const regra = metodologia?.regraDeProgressao ?? 'ATINGIR_TOPO';
    const sobe = avaliarProgressaoDaWs({ serie, carga: contexto?.carga ?? null, repeticoes, ultima: contexto?.ultima ?? null, regra });
    if (sobe) {
      const passo = textoDoPasso(arredondamentoKg, unidade);
      const palavra = metaTopo === 1 ? 'repetição' : 'repetições';
      if (regra === 'ULTRAPASSAR_FAIXA') return `Faixa superada (${repeticoes} reps)! No próximo treino a sugestão sobe +${passo}.`;
      if (regra === 'SUPERAR_VOLUME' && contexto?.carga != null && contexto.ultima?.carga != null) {
        return `Volume superado (${textoDaCarga(contexto.carga * repeticoes, unidade)})! No próximo treino a sugestão sobe +${passo}.`;
      }
      if (repeticoes === metaTopo) return `Meta de ${metaTopo} ${palavra} atingida! No próximo treino a sugestão sobe +${passo}.`;
      return `Passou de ${metaTopo} ${palavra} (meta atingida)! No próximo treino a sugestão sobe +${passo}.`;
    }
    const antes = contexto?.ultima?.carga;
    if (contexto?.carga != null && antes != null && contexto.carga > antes && metaPiso != null && repeticoes >= metaPiso) {
      const diferenca = contexto.carga - antes;
      const quanto = contexto.placasPesoKg ? textoDasPlacas(Math.round((diferenca / contexto.placasPesoKg) * 100) / 100) : textoDaCarga(diferenca, unidade);
      return `Carga evoluída (+${quanto} sobre o último treino)!`;
    }
  }
  if (serie.repsMax == null || (papel !== 'TRABALHO' && papel !== 'POS_TRABALHO') || repeticoes <= serie.repsMax) return null;
  return `Passou de ${serie.repsMax} ${serie.repsMax === 1 ? 'repetição' : 'repetições'}, o máximo da meta.`;
}