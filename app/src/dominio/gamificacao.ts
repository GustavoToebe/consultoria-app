import type {
  Emblema, FamiliaDoEmblema, LancamentoDeXp, PatenteDoAluno, Raridade, SequenciaDoAluno, Temporada, TemporadaDoHistorico,
} from '../api/gamificacaoTipos';
import { dataParaTela, inteiroComMilhar } from './formatos';

/** Textos e contas de exibição da gamificação. Quem calcula XP, patente e emblema é a API. */

const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
export const romano = (n: number): string => ROMANOS[n] ?? String(n);

/** "Bronze II"; a Lenda não tem divisão. */
export const nomeDaPatente = (p: Pick<PatenteDoAluno, 'nome' | 'divisao'>): string =>
  p.divisao ? `${p.nome} ${romano(p.divisao)}` : p.nome;

export const NOME_DA_RARIDADE: Record<Raridade, string> = { COMUM: 'Comum', RARO: 'Raro', EPICO: 'Épico', LENDARIO: 'Lendário' };

export const NOME_DA_FAMILIA: Record<FamiliaDoEmblema, string> = {
  PRESENCA: 'Presença', SEQUENCIA: 'Sequência', SEMANA: 'Semana cumprida', RECORDE: 'Recorde', SERIES: 'Séries',
  MOBILIDADE: 'Mobilidade', CARDIO: 'Cardio', CICLO: 'Ciclo fechado', ACOMPANHAMENTO: 'Acompanhamento', TEMPO_DE_CASA: 'Tempo de casa',
  TURMA: 'Turma', DIARIO: 'Diário', SECRETO: 'Secretos',
};

/** "XP" com o milhar pontuado. */
export const textoDoXp = (xp: number): string => `${String(xp).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} XP`;

/** A barra até a próxima divisão; na Lenda, cheia. */
export function progressoDaPatente(xp: number, patente: PatenteDoAluno, seguinte?: PatenteDoAluno | null) {
  if (!patente.proximo || !seguinte) return { feito: 1, total: 1, texto: 'Você chegou à patente mais alta.' };
  return {
    feito: Math.max(0, xp - patente.inicio),
    total: patente.proximo - patente.inicio,
    texto: `Faltam ${textoDoXp(Math.max(0, patente.proximo - xp))} para ${nomeDaPatente(seguinte)}`,
  };
}

/** "Termina em 23 dias": o número vem da API, o app não olha a data. */
export function textoDoFimDaTemporada({ diasRestantes }: Pick<Temporada, 'diasRestantes'>): string {
  if (diasRestantes <= 0) return 'Termina hoje';
  return diasRestantes === 1 ? 'Termina amanhã' : `Termina em ${diasRestantes} dias`;
}

/** "04/01/2027 a 04/04/2027"; a Pré-temporada não tem início. */
export const periodoDaTemporada = ({ inicio, fim }: Pick<TemporadaDoHistorico, 'inicio' | 'fim'>): string =>
  inicio ? `${dataParaTela(inicio)} a ${dataParaTela(fim)}` : `Até ${dataParaTela(fim)}`;

/** Os números do resumo de uma temporada, na ordem da tela. */
export const numerosDaTemporada = (t: Pick<TemporadaDoHistorico, 'xp' | 'semanasCumpridas' | 'treinos' | 'recordes'>) => [
  { rotulo: 'XP', valor: inteiroComMilhar(t.xp) },
  { rotulo: t.semanasCumpridas === 1 ? 'Semana cumprida' : 'Semanas cumpridas', valor: inteiroComMilhar(t.semanasCumpridas) },
  { rotulo: t.treinos === 1 ? 'Treino' : 'Treinos', valor: inteiroComMilhar(t.treinos) },
  { rotulo: t.recordes === 1 ? 'Recorde' : 'Recordes', valor: inteiroComMilhar(t.recordes) },
];

export function textoDaSequencia(s: Pick<SequenciaDoAluno, 'atual'>): string {
  if (s.atual === 0) return 'Sem sequência em andamento';
  return s.atual === 1 ? '1 semana seguida' : `${s.atual} semanas seguidas`;
}

export function textoDasFolgas(folgas: number): string {
  if (folgas === 0) return 'Sem folga guardada';
  return folgas === 1 ? '1 folga guardada' : `${folgas} folgas guardadas`;
}

/** Os que faltam menos (só os já começados e os de nome conhecido); empate vai para o de alvo menor. */
export function maisProximos(emblemas: readonly Emblema[], quantos = 3): Emblema[] {
  return emblemas
    .filter((e) => !e.conquistadoEm && e.alvo > 0 && e.atual > 0)
    .sort((a, b) => b.atual / b.alvo - a.atual / a.alvo || a.alvo - b.alvo)
    .slice(0, quantos);
}

/** Os ganhos mais recentes primeiro. */
export function ultimosGanhos(emblemas: readonly Emblema[], quantos = 4): Emblema[] {
  return emblemas
    .filter((e) => e.conquistadoEm)
    .sort((a, b) => (b.conquistadoEm ?? '').localeCompare(a.conquistadoEm ?? ''))
    .slice(0, quantos);
}

/** Na ordem das famílias do catálogo, só as que têm emblema. */
export function porFamilia(emblemas: readonly Emblema[]): { familia: FamiliaDoEmblema; nome: string; itens: Emblema[]; ganhos: number }[] {
  return (Object.keys(NOME_DA_FAMILIA) as FamiliaDoEmblema[])
    .map((familia) => {
      const itens = emblemas.filter((e) => e.familia === familia);
      return { familia, nome: NOME_DA_FAMILIA[familia], itens, ganhos: itens.filter((e) => e.conquistadoEm).length };
    })
    .filter((g) => g.itens.length > 0);
}

const ORIGEM: Record<LancamentoDeXp['origem'], string> = {
  TREINO: 'Treino concluído', SEMANA: 'Semana cumprida', RECORDE: 'Recorde de carga', EMBLEMA: 'Emblema',
};

export const textoDoLancamento = (l: Pick<LancamentoDeXp, 'origem' | 'emblema'>): string =>
  l.emblema ? `${ORIGEM[l.origem]}: ${l.emblema}` : ORIGEM[l.origem];

/** Junta os lançamentos iguais ("2 × Recorde de carga") para o resumo do treino. */
export function resumoDoXp(lancamentos: readonly LancamentoDeXp[]): { total: number; linhas: { texto: string; pontos: number }[] } {
  const linhas = new Map<string, { vezes: number; pontos: number }>();
  for (const l of lancamentos) {
    const texto = textoDoLancamento(l);
    const atual = linhas.get(texto) ?? { vezes: 0, pontos: 0 };
    linhas.set(texto, { vezes: atual.vezes + 1, pontos: atual.pontos + l.pontos });
  }
  return {
    total: lancamentos.reduce((s, l) => s + l.pontos, 0),
    linhas: [...linhas].map(([texto, l]) => ({ texto: l.vezes > 1 ? `${l.vezes} × ${texto}` : texto, pontos: l.pontos })),
  };
}

/** `AAAA-MM` deslocado em meses. */
export function mesVizinho(mes: string, passo: number): string {
  const [ano, m] = mes.split('-').map(Number);
  const total = ano * 12 + (m - 1) + passo;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number);
  return `${MESES[m - 1] ?? mes} de ${ano}`;
}
