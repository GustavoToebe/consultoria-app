import {
  cicloNaturalNaData, ciclosQueContam, diferencaEmDias, faseNaData, mediaDaMenstruacao, momentoNaData, ROTULO_DO_SINTOMA,
  type ConfigDoCiclo, type ContagemDeSintoma, type DiaDeSintomas, type FaseDoCiclo, type RegistroDeCiclo,
} from './cicloMenstrual';
import { somarDias } from './formatos';

/**
 * O resumo do ciclo, o mesmo para a aluna e para quem ela liberou com "Tudo": durações, os últimos ciclos e o que mais foi marcado.
 * Só contagem do que está registrado: não compara, não interpreta e não estima nada além da fase que o calendário já mostra.
 */

/** Abaixo disto não há resumo: um ou dois ciclos não são um padrão. */
const CICLOS_PARA_RESUMIR = 3;
const SINTOMAS_POR_GRUPO = 5;
const ORDEM_DAS_FASES = ['MENSTRUAL', 'FOLICULAR', 'OVULATORIA', 'LUTEA', 'SEM_FASE'] as const;

export interface CicloContado {
  inicio: string;
  dias: number;
  /** Nulo sem a data de fim. */
  menstruacao: number | null;
}

export interface GrupoDeSintomas {
  /** Nulo: a contagem não se divide por fase (outro momento, ou "Mostrar fases" desligado). `SEM_FASE`: os dias que não têm estimativa. */
  fase: FaseDoCiclo | 'SEM_FASE' | null;
  contagens: ContagemDeSintoma[];
}

export type ResumoDoCiclo =
  | { tipo: 'POUCOS_CICLOS' }
  | {
    tipo: 'RESUMO';
    /** Nulo e lista vazia fora do Ciclo natural. */
    ciclo: { media: number; menor: number; maior: number } | null;
    menstruacao: number | null;
    ciclos: CicloContado[];
    /** Vazio = nenhum sintoma nos dias que contam. */
    grupos: GrupoDeSintomas[];
  };

/** Os sintomas e a cólica do dia, a cólica numa linha só. Fluxo, energia, sono e humor não são sintoma. */
function marcados(dia: DiaDeSintomas): string[] {
  const colica = dia.colica && dia.colica !== 'NENHUMA' ? ['Cólica'] : [];
  return [...colica, ...(dia.sintomas ?? []).flatMap((s) => ROTULO_DO_SINTOMA[s] ?? [])];
}

function contar(dias: readonly DiaDeSintomas[]): ContagemDeSintoma[] {
  const contas = new Map<string, number>();
  for (const rotulo of dias.flatMap(marcados)) contas.set(rotulo, (contas.get(rotulo) ?? 0) + 1);
  return [...contas.entries()]
    .map(([rotulo, n]) => ({ rotulo, dias: n }))
    .sort((a, b) => b.dias - a.dias || a.rotulo.localeCompare(b.rotulo, 'pt'))
    .slice(0, SINTOMAS_POR_GRUPO);
}

const semFase = (dias: readonly DiaDeSintomas[]): GrupoDeSintomas[] => {
  const contagens = contar(dias);
  return contagens.length ? [{ fase: null, contagens }] : [];
};

export function resumoDoCiclo(registros: readonly RegistroDeCiclo[], dias: readonly DiaDeSintomas[], config: ConfigDoCiclo): ResumoDoCiclo {
  const natural = cicloNaturalNaData(registros, config.momentos, config.hoje);
  if (!natural) {
    const desde = momentoNaData(config.momentos, config.hoje)!.inicio;
    return { tipo: 'RESUMO', ciclo: null, menstruacao: null, ciclos: [], grupos: semFase(dias.filter((d) => d.data >= desde && d.data <= config.hoje)) };
  }
  const contados = ciclosQueContam(natural.registros);
  if (contados.length < CICLOS_PARA_RESUMIR) return { tipo: 'POUCOS_CICLOS' };
  const duracoes = contados.map((c) => c.dias);
  // Só ciclos fechados: a fase estimada do ciclo aberto ainda pode mudar.
  const nosCiclos = dias.filter((d) => contados.some((c) => d.data >= c.registro.inicio && d.data <= somarDias(c.registro.inicio, c.dias - 1)));
  return {
    tipo: 'RESUMO',
    ciclo: { media: Math.round(duracoes.reduce((a, b) => a + b, 0) / duracoes.length), menor: Math.min(...duracoes), maior: Math.max(...duracoes) },
    // Os mesmos ciclos das barras: a menstruação do ciclo aberto não entra.
    menstruacao: mediaDaMenstruacao(contados.map((c) => c.registro)),
    ciclos: contados.map(({ registro, dias: quantos }) => ({
      inicio: registro.inicio, dias: quantos, menstruacao: registro.fim ? diferencaEmDias(registro.inicio, registro.fim) + 1 : null,
    })),
    grupos: !config.mostrarFases ? semFase(nosCiclos) : ORDEM_DAS_FASES.flatMap((fase) => {
      const contagens = contar(nosCiclos.filter((d) => (faseNaData(registros, config, d.data).fase ?? 'SEM_FASE') === fase));
      return contagens.length ? [{ fase, contagens }] : [];
    }),
  };
}

/** "Cólica: 6 dias · Inchaço: 1 dia". */
export const textoDasContagens = (contagens: readonly ContagemDeSintoma[]): string =>
  contagens.map((c) => `${c.rotulo}: ${c.dias} ${c.dias === 1 ? 'dia' : 'dias'}`).join(' · ');
