import type { SessaoConcluidaDoServidor } from '../api/tipos';
import { segundosParaMinutos } from './conclusaoDoTreino';
import { SEM_DADO } from './formatos';
import { textoDaDuracaoDoTreino, textoDoEsforco, tituloDoTreino } from './treinoConcluidoNaFicha';

/**
 * Esforço (0 a 10) e duração por treino concluído, na aba Evolução da ficha (`treinador/treinoConcluido/CartaoEsforcoEDuracao`).
 * Só reorganiza o que o aluno informou ao salvar o treino: treino sem esforço (ou sem duração) fica fora daquela série,
 * nunca vira zero, e na tabela aparece "—". Sem tendência nem juízo. Pura.
 */

export interface PontoPorTreino { chave: string; data: string; valor: number }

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
  return {
    restrito: concluidas.some((s) => !!s.restrito),
    esforco: concluidas.flatMap((s) => (textoDoEsforco(s.esforco) && typeof s.esforco === 'number' ? [{ chave: chave(s), data: s.data, valor: s.esforco }] : [])),
    duracao: concluidas.flatMap((s) => (s.duracaoSegundos != null ? [{ chave: chave(s), data: s.data, valor: Math.max(1, segundosParaMinutos(s.duracaoSegundos)) }] : [])),
    linhas: [...concluidas].reverse().map((s) => ({
      chave: chave(s),
      data: s.data,
      nome: tituloDoTreino(s),
      esforco: textoDoEsforco(s.esforco)?.replace('Esforço ', '') ?? SEM_DADO,
      duracao: textoDaDuracaoDoTreino(s) ?? SEM_DADO,
    })),
  };
}
