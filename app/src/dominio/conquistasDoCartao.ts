import type { Emblema, EstiloDoElo, FaceDoEmblema, PaginaDoExtrato, Rank, Raridade, ResumoDaGamificacao } from '../api/gamificacaoTipos';
import { hojeEmBrasilia } from './financeiro';
import { nomeDaPatente, textoDoXp } from './gamificacao';

/** As conquistas e o elo que entram na imagem de compartilhar. Só regra, sem desenho. */

/** Quantos emblemas a imagem desenha; o resto vira "+ 2". */
export const MAXIMO_DE_EMBLEMAS = 3;

export type EmblemaDoCartao = FaceDoEmblema & Pick<Emblema, 'descricao'>;

const PESO: Record<Raridade, number> = { COMUM: 0, RARO: 1, EPICO: 2, LENDARIO: 3 };

/** Família Diário (dieta e água) é privada: nunca sai na imagem, nem no texto. */
export const podeCompartilhar = (e: Emblema): boolean => e.familia !== 'DIARIO' && !!e.titulo && !!e.conquistadoEm;

export const diaDaConquista = (e: Pick<Emblema, 'conquistadoEm'>): string | null => (e.conquistadoEm ? hojeEmBrasilia(new Date(e.conquistadoEm)) : null);

/** Os emblemas ganhos no dia do treino, os mais raros primeiro (empate: o grau maior; depois, a ordem do catálogo). */
export const emblemasDoDia = (emblemas: readonly Emblema[], data: string): EmblemaDoCartao[] =>
  emblemas
    .filter((e) => podeCompartilhar(e) && diaDaConquista(e) === data)
    .sort((a, b) => PESO[b.raridade] - PESO[a.raridade] || b.grau - a.grau);

export interface EloDoCartao {
  patente: Rank;
  /** O desenho que o aluno escolheu; sem ele, o Lapidado. */
  estilo?: EstiloDoElo;
  nome: string;
  /** "+55 XP hoje"; sem XP conhecido, nulo. */
  xp: string | null;
}

/**
 * O elo de agora e o XP de hoje. Só no treino de hoje: o elo que a pessoa tinha noutro dia não é guardado. O XP de um dia que
 * não está inteiro na página do extrato não aparece: meia soma seria mentira.
 */
export function eloDoCartao({ resumo, extrato, data, hoje }: { resumo: ResumoDaGamificacao; extrato: PaginaDoExtrato; data: string; hoje: string }): EloDoCartao | null {
  if (!resumo.ativa || data !== hoje) return null;
  const inteiro = !extrato.temMais || extrato.itens.some((l) => l.data < data);
  const pontos = inteiro ? extrato.itens.filter((l) => l.data === data).reduce((s, l) => s + l.pontos, 0) : 0;
  return { patente: resumo.patente, estilo: resumo.estiloDoElo, nome: nomeDaPatente(resumo.patente), xp: pontos > 0 ? `+${textoDoXp(pontos)} hoje` : null };
}

/** O que a tela sabe das conquistas deste treino. `fora`: a consultoria não usa a gamificação, e as duas opções somem. */
export type ConquistasDoTreino =
  | { estado: 'fora' | 'carregando' | 'semInternet' | 'naFila' | 'falhou' }
  | { estado: 'pronto'; emblemas: readonly EmblemaDoCartao[]; elo: EloDoCartao | null };

/** `online` e `naFila` só pesam enquanto não há resposta: o servidor calcula as conquistas quando o treino chega nele. */
export function conquistasDoTreino({ habilitado, online, naFila, falhou, resposta, data, hoje }: {
  habilitado: boolean; online: boolean; naFila: boolean; falhou: boolean; data: string; hoje: string;
  resposta: { resumo: ResumoDaGamificacao; emblemas: readonly Emblema[]; extrato: PaginaDoExtrato } | undefined;
}): ConquistasDoTreino {
  if (!habilitado || resposta?.resumo.ativa === false) return { estado: 'fora' };
  if (resposta) return { estado: 'pronto', emblemas: emblemasDoDia(resposta.emblemas, data), elo: eloDoCartao({ ...resposta, data, hoje }) };
  return { estado: !online ? 'semInternet' : naFila ? 'naFila' : falhou ? 'falhou' : 'carregando' };
}

const MOTIVO = {
  fora: 'Não disponível', carregando: 'Carregando', semInternet: 'Precisa de internet', naFila: 'Depois de enviar o treino', falhou: 'Não carregou agora',
} as const;

/** `null` = a opção pode ser usada. */
export function motivoSemConquistas(layout: 'conquistas' | 'elo', c: ConquistasDoTreino): string | null {
  if (c.estado !== 'pronto') return MOTIVO[c.estado];
  if (layout === 'conquistas') return c.emblemas.length ? null : 'Sem emblema neste treino';
  return c.elo ? null : 'Só no treino de hoje';
}
