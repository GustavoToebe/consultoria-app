import type { Inadimplente, OrdemDosInadimplentes, PaginaInadimplentes } from '../api/financeiroTipos';
import { dataSemAnoCorrente } from './datasRelativas';
import { hojeEmBrasilia } from './financeiro';
import { centavosParaTela } from './formatos';
import { contagemParaTela } from './numeros';

/**
 * Inadimplentes agrupados por aluno (`GET /financeiro/inadimplentes/por-aluno`, passo 2 de `docs/planos/inadimplencia.md`): os
 * textos de cada linha e dos totais. Todo número vem pronto da API; aqui só se formata. As ações da linha agem sobre a
 * cobrança mais antiga do aluno (`cobrancaMaisAntigaId`).
 */

/** A API devolve 50 alunos por página. */
export const ALUNOS_POR_PAGINA = 50;

export const ORDENS_DOS_INADIMPLENTES: { valor: OrdemDosInadimplentes; rotulo: string }[] = [
  { valor: 'DIAS', rotulo: 'Mais dias de atraso' },
  { valor: 'VALOR', rotulo: 'Maior valor' },
];

export const TEXTO_SEM_INADIMPLENTES = 'Nenhum aluno com cobrança vencida.';

export const TEXTO_COBRANCA_MUDOU = 'Essa cobrança mudou. Recarregamos a lista para você conferir.';

/** `botaoDoWhatsApp` nulo: a cobrança saiu de "em aberto" (ou o aluno foi anonimizado) e não há mensagem a mandar. */
export const TEXTO_SEM_MENSAGEM = 'Não há mensagem de cobrança para este aluno agora. Recarregamos a lista.';

const plural = (n: number, um: string, varios: string) => `${contagemParaTela(n)} ${n === 1 ? um : varios}`;

/** "1 cobrança em aberto" / "3 cobranças em aberto". */
export const cobrancasEmAbertoParaTela = (n: number): string => plural(n, 'cobrança em aberto', 'cobranças em aberto');

/** O maior atraso, na linha do celular: "Atraso de 1 dia" / "Atraso de 44 dias". */
export const atrasoDoAlunoParaTela = (dias: number): string => `Atraso de ${diasParaTela(dias)}`;

/** O maior atraso na coluna da tabela (o cabeçalho já diz "Maior atraso"): "1 dia" / "44 dias". */
export const diasParaTela = (dias: number): string => plural(dias, 'dia', 'dias');

/**
 * Data do último lembrete no dia de Brasília (`ultimoLembreteEm` é um instante): "12/10" no ano corrente, "12/10/2025" em
 * outro. Nulo = nenhum lembrete enviado.
 */
export function dataDoLembrete(instante: string | null, hoje: string = hojeEmBrasilia()): string | null {
  if (!instante) return null;
  const t = Date.parse(instante);
  return Number.isNaN(t) ? null : dataSemAnoCorrente(hojeEmBrasilia(new Date(t)), hoje);
}

/** Na linha do celular: "Último lembrete em 12/10" ou "Nenhum lembrete enviado". */
export function ultimoLembreteParaTela(instante: string | null, hoje?: string): string {
  const data = dataDoLembrete(instante, hoje);
  return data ? `Último lembrete em ${data}` : 'Nenhum lembrete enviado';
}

/** Na coluna da tabela (cabeçalho "Último lembrete"): "12/10" ou "Nenhum enviado". */
export function lembreteNaColuna(instante: string | null, hoje?: string): string {
  return dataDoLembrete(instante, hoje) ?? 'Nenhum enviado';
}

export const nomeDoInadimplente = (i: Pick<Inadimplente, 'alunoNome'>): string => i.alunoNome ?? '—';

/** O nome acessível da linha: quem, quanto, há quanto tempo e o lembrete, numa frase. */
export function rotuloDoInadimplente(i: Inadimplente, hoje?: string): string {
  return `${i.alunoNome ?? 'Aluno'}: ${centavosParaTela(i.totalCentavos)}, ${cobrancasEmAbertoParaTela(i.cobrancasEmAberto)}, `
    + `${atrasoDoAlunoParaTela(i.maiorAtrasoDias).toLowerCase()}, ${ultimoLembreteParaTela(i.ultimoLembreteEm, hoje).toLowerCase()}`;
}

/** Os três totais do topo, de todas as páginas: alunos, cobranças vencidas e valor devido (nulo vira "—", nunca zero). */
export function totaisDosInadimplentes(p: Pick<PaginaInadimplentes, 'total' | 'cobrancas' | 'valorTotalCentavos'>): { rotulo: string; valor: string; centavos?: number | null }[] {
  return [
    { rotulo: 'Alunos', valor: contagemParaTela(p.total) },
    { rotulo: 'Cobranças vencidas', valor: contagemParaTela(p.cobrancas) },
    { rotulo: 'Valor devido', valor: centavosParaTela(p.valorTotalCentavos), centavos: p.valorTotalCentavos },
  ];
}

/** Quantas páginas a lista tem (pelo menos uma). */
export const paginasDosInadimplentes = (total: number): number => Math.max(1, Math.ceil(total / ALUNOS_POR_PAGINA));
