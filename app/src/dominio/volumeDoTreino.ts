import type { Configuracao, ExercicioPlano, Sessao, TipoSessao } from '../api/tipos';
import { definicaoDoProtocolo, modoDoBloco, protocoloDoBloco, tempoTotalDoBloco } from './cardio';
import { nomeDoTipo, papelDe } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

/**
 * Contagem do que está cadastrado no treino (pedido do Saraiva, 11/12): UMA regra para o "Resumo da sessão" (uma sessão) e
 * o "Resumo da semana" (todas as sessões do plano, cada uma contada uma vez: o plano é semanal, `frequenciaSemanal` não
 * multiplica). Só soma; nada de meta, média ou percentual. A sessão usa a projeção `resumoDaSessaoPorContagem`.
 */

/** O exercício sem grupo muscular na biblioteca (ex.: fora da biblioteca); fica por último e a tela o mostra em tom suave. */
export const SEM_GRUPO = 'Sem grupo';

/** Tipos de sessão que contam em "N sessões de treino"; descanso e off ativo entram só com o que tiverem (o cardio, por exemplo). */
const TIPOS_DE_TREINO: readonly TipoSessao[] = ['TREINO', 'ACESSORIOS'];

export interface CardioPorTipo {
  /** "Contínuo", ou o nome curto do protocolo do intervalado ("HIIT curto", "SIT", "Intervalado"). */
  tipo: string;
  segundos: number;
}

export interface CardioDoResumo {
  /** Soma de todos os blocos com tempo; arredonde só ao mostrar (`minutosDoCardio`). */
  segundos: number;
  /** Sessões com pelo menos um item de cardio (com ou sem duração). */
  sessoes: number;
  /** Blocos sem tempo (só distância, intervalado incompleto) e itens de cardio sem bloco: nunca viram número. */
  semDuracao: number;
  /** Do maior para o menor tempo; empate na ordem em que o tipo aparece. */
  porTipo: CardioPorTipo[];
}

export interface GrupoNoResumo {
  grupo: string;
  seriesDeTrabalho: number;
  /** Em quantas sessões o grupo tem série de trabalho ("2×/semana" no resumo da semana). */
  sessoes: number;
}

export interface ResumoDoTreino {
  /** Sessões contadas e, dentre elas, as de treino (`TIPOS_DE_TREINO`). */
  sessoes: number;
  sessoesDeTreino: number;
  /** Alguma sessão sem dia fixo (`diaSemana` nulo): a tela avisa que cada sessão conta uma vez na semana. */
  semDiaFixo: boolean;
  exercicios: number;
  series: number;
  seriesDeTrabalho: number;
  /** Quantas séries de cada tipo, na ordem em que o tipo aparece primeiro; `nome` é o da metodologia (tipo fora dela, o código). */
  porTipo: { codigo: string; nome: string; quantidade: number }[];
  /** Séries de trabalho por grupo; a ordem é a de `ordem` (`SEM_GRUPO` sempre por último). */
  porGrupoMuscular: GrupoNoResumo[];
  cardio: CardioDoResumo;
}

/** Sessão: grupos em ordem alfabética (o desenho de sempre). Semana: do maior para o menor volume, empate em ordem alfabética. */
export type OrdemDosGrupos = 'alfabetica' | 'volume';

const tipoDoBloco = (c: NonNullable<ExercicioPlano['series'][number]['cardio']>): string =>
  modoDoBloco(c) === 'CONTINUO' ? 'Contínuo' : definicaoDoProtocolo(protocoloDoBloco(c)).curto;

/**
 * As contagens de um conjunto de sessões. Série de trabalho = tipo com papel `TRABALHO` na metodologia (nula usa a padrão);
 * cardio e série sem tipo contam em `series`, mas não em `seriesDeTrabalho` nem em `porTipo`. `grupoMuscularDe` devolve o
 * grupo da biblioteca (nulo ou vazio = `SEM_GRUPO`); grupo sem série de trabalho não aparece. Cardio só o cadastrado como
 * item (`modalidade` CARDIO), pelo tempo de cada bloco (`tempoTotalDoBloco`); o texto antigo `Sessao.cardio` não entra.
 */
export function resumoDoTreino(
  sessoes: readonly Sessao[],
  config: Configuracao | null,
  grupoMuscularDe: (e: ExercicioPlano) => string | null,
  ordem: OrdemDosGrupos = 'alfabetica',
): ResumoDoTreino {
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const porTipo = new Map<string, { codigo: string; nome: string; quantidade: number }>();
  const porGrupo = new Map<string, GrupoNoResumo>();
  const cardioPorTipo = new Map<string, number>();
  let exercicios = 0;
  let series = 0;
  let seriesDeTrabalho = 0;
  let segundosDeCardio = 0;
  let sessoesComCardio = 0;
  let semDuracao = 0;
  for (const sessao of sessoes) {
    const gruposDaSessao = new Set<string>();
    let temCardio = false;
    exercicios += sessao.exercicios.length;
    for (const ex of sessao.exercicios) {
      const cardio = ex.modalidade === 'CARDIO';
      if (cardio) {
        temCardio = true;
        if (ex.series.length === 0) semDuracao++;
      }
      let doExercicio = 0;
      for (const s of ex.series) {
        series++;
        const codigo = s.tipo?.trim();
        if (codigo) {
          const atual = porTipo.get(codigo);
          if (atual) atual.quantidade++;
          else porTipo.set(codigo, { codigo, nome: nomeDoTipo(cfg, codigo), quantidade: 1 });
        }
        if (cardio) {
          const t = s.cardio ? tempoTotalDoBloco(s.cardio) : null;
          if (t == null || !s.cardio) semDuracao++;
          else {
            segundosDeCardio += t;
            const tipo = tipoDoBloco(s.cardio);
            cardioPorTipo.set(tipo, (cardioPorTipo.get(tipo) ?? 0) + t);
          }
        } else if (papelDe(cfg, s.tipo) === 'TRABALHO') doExercicio++;
      }
      seriesDeTrabalho += doExercicio;
      if (doExercicio > 0) {
        const nome = grupoMuscularDe(ex)?.trim() || SEM_GRUPO;
        const g = porGrupo.get(nome) ?? { grupo: nome, seriesDeTrabalho: 0, sessoes: 0 };
        g.seriesDeTrabalho += doExercicio;
        if (!gruposDaSessao.has(nome)) {
          gruposDaSessao.add(nome);
          g.sessoes++;
        }
        porGrupo.set(nome, g);
      }
    }
    if (temCardio) sessoesComCardio++;
  }
  const alfabetica = (a: GrupoNoResumo, b: GrupoNoResumo) => a.grupo.localeCompare(b.grupo, 'pt-BR');
  const porGrupoMuscular = [...porGrupo.values()].sort((a, b) => {
    if (a.grupo === SEM_GRUPO || b.grupo === SEM_GRUPO) return a.grupo === SEM_GRUPO ? 1 : -1;
    return ordem === 'volume' ? b.seriesDeTrabalho - a.seriesDeTrabalho || alfabetica(a, b) : alfabetica(a, b);
  });
  return {
    sessoes: sessoes.length,
    sessoesDeTreino: sessoes.filter((s) => TIPOS_DE_TREINO.includes(s.tipo)).length,
    semDiaFixo: sessoes.some((s) => s.diaSemana == null),
    exercicios,
    series,
    seriesDeTrabalho,
    porTipo: [...porTipo.values()],
    porGrupoMuscular,
    cardio: {
      segundos: segundosDeCardio,
      sessoes: sessoesComCardio,
      semDuracao,
      // `sort` é estável: empate fica na ordem em que o tipo apareceu.
      porTipo: [...cardioPorTipo].map(([tipo, segundos]) => ({ tipo, segundos })).sort((a, b) => b.segundos - a.segundos),
    },
  };
}

/** Minutos para a tela: arredonda uma vez, no total (dois blocos de 90 s dão 3 min, não 2 + 2); com tempo, nunca "0 min". */
export const minutosDoCardio = (segundos: number): number => (segundos > 0 ? Math.max(1, Math.round(segundos / 60)) : 0);

/** "Cardio 50 min": o selo do cabeçalho da sessão e da linha de totais da semana; nulo sem cardio com tempo. */
export function textoDoSeloDeCardio(c: Pick<CardioDoResumo, 'segundos'>): string | null {
  return c.segundos > 0 ? `Cardio ${minutosDoCardio(c.segundos)} min` : null;
}

/** "Contínuo · 50 min" (uma linha por tipo, no bloco Cardio da sessão e da semana). */
export const textoDoCardioPorTipo = (t: CardioPorTipo): string => `${t.tipo} · ${minutosDoCardio(t.segundos)} min`;

/** "2 sem duração": blocos ou itens de cardio sem tempo; nulo quando todos têm. */
export const textoSemDuracao = (c: Pick<CardioDoResumo, 'semDuracao'>): string | null => (c.semDuracao > 0 ? `${c.semDuracao} sem duração` : null);
