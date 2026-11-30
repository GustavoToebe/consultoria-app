import type { ConteudoDieta } from '../api/tipos';
import { type AbaDosComplementos, faltaNoSuplemento, problemasDosComplementos } from './complementosDaDieta';

/**
 * Índice do editor de dieta em duas colunas (30/11): as refeições e, depois delas, os complementos (Orientações,
 * Observações, Suplementação e, só com `ERGOGENICO_LER`, Outros). O que está no editor é uma refeição (pelo uid) ou um
 * complemento (pela aba). Os complementos são da raiz da dieta, não da variação: trocar de variação não muda a escolha.
 */
export type EscolhaDaDieta = { tipo: 'refeicao'; uid: string } | { tipo: 'complemento'; aba: AbaDosComplementos };

export interface ComplementoNoIndice {
  aba: AbaDosComplementos;
  titulo: string;
  /** Linha de baixo do item ("3 orientações", "Nenhum ainda"). */
  meta: string;
  /** O que falta (selo do item): perigo = a API recusa; atenção = só aviso. */
  pendencia: { texto: string; tipo: 'perigo' | 'atencao' } | null;
}

const contagem = (n: number, um: string, varios: string, nenhum: string) => (n === 0 ? nenhum : n === 1 ? `1 ${um}` : `${n} ${varios}`);

type Complementos = Pick<ConteudoDieta, 'orientacoes' | 'observacoes' | 'suplementacao' | 'ergogenicos'>;

export const TITULO_DO_COMPLEMENTO: Record<AbaDosComplementos, string> = {
  orientacoes: 'Orientações',
  observacoes: 'Observações',
  suplementacao: 'Suplementação',
  outros: 'Outros',
};

/**
 * Os itens dos complementos no índice, na ordem das abas. A pendência da Suplementação diz o que falta ("Falta a dose",
 * "2 sem dose"); as outras, "Corrigir" quando a API recusaria. Sem título na orientação não é pendência (só aviso no campo).
 */
export function complementosNoIndice(c: Complementos, veErgogenicos: boolean): ComplementoNoIndice[] {
  const problemas = problemasDosComplementos(c);
  const corrigir = (aba: AbaDosComplementos) => (problemas[aba] === 'perigo' ? { texto: 'Corrigir', tipo: 'perigo' as const } : null);
  const texto = (c.observacoes ?? '').trim();
  const itens: ComplementoNoIndice[] = [
    { aba: 'orientacoes', titulo: TITULO_DO_COMPLEMENTO.orientacoes, meta: contagem(c.orientacoes.length, 'orientação', 'orientações', 'Nenhuma ainda'), pendencia: corrigir('orientacoes') },
    { aba: 'observacoes', titulo: TITULO_DO_COMPLEMENTO.observacoes, meta: texto ? 'Com texto' : 'Sem texto', pendencia: corrigir('observacoes') },
    { aba: 'suplementacao', titulo: TITULO_DO_COMPLEMENTO.suplementacao, meta: contagem(c.suplementacao.length, 'suplemento', 'suplementos', 'Nenhum ainda'), pendencia: pendenciaDaSuplementacao(c) },
  ];
  if (veErgogenicos) {
    const n = (c.ergogenicos ?? []).length;
    itens.push({ aba: 'outros', titulo: TITULO_DO_COMPLEMENTO.outros, meta: contagem(n, 'item', 'itens', 'Nenhum ainda'), pendencia: corrigir('outros') });
  }
  return itens;
}

function pendenciaDaSuplementacao(c: Complementos): ComplementoNoIndice['pendencia'] {
  const problema = problemasDosComplementos(c).suplementacao;
  if (problema === 'perigo') return { texto: 'Corrigir', tipo: 'perigo' };
  if (!problema) return null;
  const faltas = c.suplementacao.map(faltaNoSuplemento).filter((f): f is string => f !== null);
  const semNome = faltas.filter((f) => f === 'Falta o nome').length;
  const semDose = faltas.length - semNome;
  if (faltas.length === 1) return { texto: faltas[0], tipo: 'atencao' };
  // Vários: o nome falta primeiro (sem nome a dose nem é conferida, `faltaNoSuplemento`).
  if (semNome > 0) return { texto: semDose > 0 ? `${faltas.length} incompletos` : `${semNome} sem nome`, tipo: 'atencao' };
  return { texto: `${semDose} sem dose`, tipo: 'atencao' };
}

/**
 * A aba do complemento com problema, para o "Ir ao primeiro": suplemento (pelo uid) vai à Suplementação e item de
 * Outros, a Outros (só com a aba à vista); nada disso, `null` (o problema é de refeição ou da configuração).
 */
export function abaDoProblema(c: Complementos, uids: readonly string[], veErgogenicos: boolean): AbaDosComplementos | null {
  if (c.suplementacao.some((s) => uids.includes(s.uid))) return 'suplementacao';
  if (veErgogenicos && (c.ergogenicos ?? []).some((e) => uids.includes(e.uid))) return 'outros';
  return null;
}

/**
 * O que o editor mostra de fato. Refeição que saiu da lista (desfazer, outra variação, modelo aplicado) cai na primeira;
 * sem refeição, no primeiro complemento. Complemento escolhido fica (Outros sem permissão vira Orientações).
 */
export function escolhaValida(escolha: EscolhaDaDieta | null, uidsDasRefeicoes: readonly string[], veErgogenicos: boolean): EscolhaDaDieta {
  if (escolha?.tipo === 'complemento') return escolha.aba === 'outros' && !veErgogenicos ? { tipo: 'complemento', aba: 'orientacoes' } : escolha;
  if (escolha && uidsDasRefeicoes.includes(escolha.uid)) return escolha;
  return uidsDasRefeicoes[0] ? { tipo: 'refeicao', uid: uidsDasRefeicoes[0] } : { tipo: 'complemento', aba: 'orientacoes' };
}
