import type { PatenteDasRegras, PatenteDoAluno } from '../api/gamificacaoTipos';
import { degraus } from './explicacaoDaGamificacao';
import { paraBusca } from './filtrosComuns';
import { nomeDaPatente, progressoDaPatente, textoDoXp } from './gamificacao';
import { primeiroNome } from './gruposDeAlunos';

/**
 * Os alunos de uma patente em Configurações › Gamificação: a divisão, o progresso e quanto falta saem do XP e dos inícios que a
 * API manda (`divisoes[].xp`); nenhuma tabela fixa aqui.
 */

/** Cabe em três linhas de 4, quatro de 3, seis de 2: a página cheia nunca sobra vaga. */
export const ALUNOS_POR_PAGINA = 12;
/** Até quantos XP de subir o aluno ganha o "Quase lá". */
const XP_DO_QUASE_LA = 20;

export interface AlunoNoDegrau {
  id: string;
  nome: string;
  xp: number;
  degrau: PatenteDoAluno;
  feito: number;
  total: number;
  /** Nulo na Lenda: não há para onde subir. */
  faltam: number | null;
  /** "Faltam 12 XP para Ferro II"; na Lenda, só o XP. */
  progresso: string;
  quaseLa: boolean;
}

export function alunosDaPatente(patentes: readonly PatenteDasRegras[], codigo: PatenteDoAluno['codigo']): AlunoNoDegrau[] {
  const todos = degraus(patentes);
  const dela = todos.filter((d) => d.codigo === codigo);
  return (patentes.find((p) => p.codigo === codigo)?.alunos ?? []).map((a) => {
    const degrau = dela.findLast((d) => a.xp >= d.inicio) ?? dela[0];
    const seguinte = todos[todos.indexOf(degrau) + 1];
    const { feito, total, texto } = progressoDaPatente(a.xp, degrau, seguinte);
    const faltam = seguinte ? Math.max(0, seguinte.inicio - a.xp) : null;
    return { ...a, degrau, feito, total, faltam, progresso: seguinte ? texto : textoDoXp(a.xp), quaseLa: faltam !== null && faltam <= XP_DO_QUASE_LA };
  });
}

/** O que o leitor de tela ouve na linha: "Lucas, Ferro III, faltam 12 XP para Ferro II. Abrir ficha." */
export const falaDoAluno = (a: AlunoNoDegrau): string =>
  `${a.nome}, ${nomeDaPatente(a.degrau)}, ${a.progresso.replace(/^F/, 'f')}. Abrir ficha.`;

export type OrdemNaPatente = 'SUBIR' | 'NOME';

/** Na Lenda ninguém sobe mais: a mesma ordem vira a de quem tem mais XP. */
export const ordensNaPatente = (temParaOndeSubir: boolean): { valor: OrdemNaPatente; rotulo: string }[] => [
  { valor: 'SUBIR', rotulo: temParaOndeSubir ? 'Mais perto de subir' : 'Mais XP' },
  { valor: 'NOME', rotulo: 'Nome' },
];

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

export interface FiltroNaPatente {
  /** O XP em que a divisão escolhida começa; nulo = todas. */
  divisao: number | null;
  busca: string;
  ordem: OrdemNaPatente;
}

export function filtrarAlunosDaPatente(alunos: readonly AlunoNoDegrau[], { divisao, busca, ordem }: FiltroNaPatente): AlunoNoDegrau[] {
  const termo = paraBusca(busca);
  return alunos
    .filter((a) => (divisao === null || a.degrau.inicio === divisao) && paraBusca(a.nome).includes(termo))
    .sort((a, b) => (ordem === 'NOME' ? 0 : a.faltam !== null && b.faltam !== null ? a.faltam - b.faltam : b.xp - a.xp) || porNome(a, b));
}

/** Para a patente vazia: quem, nas de baixo, tem mais XP. Nulo sem ninguém abaixo. */
export function maisPertoDaPatente(patentes: readonly PatenteDasRegras[], codigo: PatenteDoAluno['codigo']) {
  const i = patentes.findIndex((p) => p.codigo === codigo);
  const [aluno] = patentes.slice(0, Math.max(0, i)).flatMap((p) => p.alunos ?? []).sort((a, b) => b.xp - a.xp || porNome(a, b));
  return aluno ? { id: aluno.id, primeiroNome: primeiroNome(aluno.nome), faltam: textoDoXp(patentes[i].divisoes[0].xp - aluno.xp) } : null;
}

/** Colunas da lista pela largura do cartão (nunca da janela), no tamanho de texto padrão: uma a cada 300 px, de 1 a 4. */
export const colunasDosAlunos = (largura: number): number => Math.min(4, Math.max(1, Math.floor(largura / 300)));
