import type { SessaoConcluidaDoServidor } from '../api/tipos';
import { segundosParaMinutos } from './conclusaoDoTreino';
import { plural, SEM_DADO } from './formatos';
import { textoDaDuracaoDoTreino, textoDoEsforco, tituloDoTreino } from './treinoConcluidoNaFicha';

/**
 * Esforço (0 a 10) e duração por treino concluído, na aba Evolução da ficha (`treinador/treinoConcluido/CartaoEsforcoEDuracao`).
 * Só reorganiza o que o aluno informou ao salvar o treino: treino sem esforço (ou sem duração) fica fora daquela série,
 * nunca vira zero, e na tabela aparece "—". A média e a comparação são contas dos valores informados, sem juízo. Pura.
 */

export interface PontoPorTreino {
  chave: string;
  data: string;
  /** Nome da sessão na versão executada (não o apelido do dia): é ele que dá a letra e a cor. */
  sessao: string;
  nome: string;
  valor: number;
  /** O aluno marcou "Fiz em parte". */
  parcial: boolean;
}

export interface LinhaPorTreino {
  chave: string;
  data: string;
  nome: string;
  esforco: string;
  duracao: string;
}

export interface EsforcoEDuracao {
  esforco: PontoPorTreino[];
  /** Minutos. */
  duracao: PontoPorTreino[];
  /** Da mais recente para a mais antiga. */
  linhas: LinhaPorTreino[];
  /** A equipe sem `ALUNO_SENSIVEL_LER` não recebe o esforço (decisão de 30/11): não é "sem esforço", é conteúdo restrito. */
  restrito: boolean;
}

const ordem = (a: SessaoConcluidaDoServidor, b: SessaoConcluidaDoServidor) =>
  a.data.localeCompare(b.data) || (a.inicioEm ?? '').localeCompare(b.inicioEm ?? '');

/** Só as concluídas com id (a reaberta não conta), da mais antiga para a mais recente nas séries. */
export function esforcoEDuracao(sessoes: readonly SessaoConcluidaDoServidor[]): EsforcoEDuracao {
  const concluidas = sessoes.filter((s) => s.concluida && !!s.id).sort(ordem);
  const chave = (s: SessaoConcluidaDoServidor) => s.id ?? `${s.planoVersaoId}:${s.sessaoUid}:${s.data}`;
  const ponto = (s: SessaoConcluidaDoServidor, valor: number): PontoPorTreino => ({
    chave: chave(s), data: s.data, sessao: s.sessaoNome?.trim() || tituloDoTreino(s), nome: tituloDoTreino(s), valor, parcial: s.resultado === 'PARCIAL',
  });
  return {
    restrito: concluidas.some((s) => !!s.restrito),
    esforco: concluidas.flatMap((s) => (textoDoEsforco(s.esforco) && typeof s.esforco === 'number' ? [ponto(s, s.esforco)] : [])),
    duracao: concluidas.flatMap((s) => (s.duracaoSegundos != null ? [ponto(s, Math.max(1, segundosParaMinutos(s.duracaoSegundos)))] : [])),
    linhas: [...concluidas].reverse().map((s) => ({
      chave: chave(s),
      data: s.data,
      nome: tituloDoTreino(s),
      esforco: textoDoEsforco(s.esforco)?.replace('Esforço ', '') ?? SEM_DADO,
      duracao: textoDaDuracaoDoTreino(s) ?? SEM_DADO,
    })),
  };
}

/** Com menos respostas que isto, o esforço é uma frase, não um gráfico. */
export const MINIMO_PARA_O_GRAFICO_DO_ESFORCO = 3;

/** "O aluno informou o esforço em 1 de 5 treinos."; com todos respondidos, nulo (o gráfico já diz tudo). */
export function textoDoEsforcoInformado(respostas: number, treinos: number): string | null {
  if (respostas === 0) return 'O aluno não informou o esforço em nenhum treino deste período.';
  if (respostas === treinos && treinos >= MINIMO_PARA_O_GRAFICO_DO_ESFORCO) return null;
  return `O aluno informou o esforço em ${respostas} de ${plural(treinos, 'treino', 'treinos')}.`;
}

/** Média inteira em minutos; `null` sem valor nenhum. */
export const mediaDeMinutos = (pontos: readonly PontoPorTreino[]): number | null =>
  pontos.length ? Math.round(pontos.reduce((t, p) => t + p.valor, 0) / pontos.length) : null;

/** "5 min a mais que no período anterior (60 min)"; `null` sem período anterior com treino. */
export function comparacaoDaMedia(atual: number, anterior: number | null): string | null {
  if (anterior === null) return null;
  const d = atual - anterior;
  return d === 0 ? `igual ao período anterior (${anterior} min)` : `${Math.abs(d)} min a ${d > 0 ? 'mais' : 'menos'} que no período anterior (${anterior} min)`;
}
