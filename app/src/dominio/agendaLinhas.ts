/**
 * As linhas da janela "Criar" da Agenda (29/12; `docs/planos/agenda-criar-google-29-12.md`): o que cada uma mostra fechada
 * (horário, notificações, local e link) e o novo item desenhado no dia da pessoa. Tudo puro: a tela só mostra.
 */
import type { AgendaPessoal } from '../api/agendaTipos';
import { DIAS_DA_SEMANA_POR_EXTENSO, itemDeCompromisso, itemDeEvento, type ItemDoCalendario, MESES_CURTOS, nomeDoMes } from './agendaCalendario';
import type { FaixaDaGrade } from './agendaArraste';
import type { TipoDaCriacao } from './agendaCriacao';
import type { FormularioDoEvento } from './agendaEvento';
import {
  fimDaHora, type FormularioDoCompromisso, horaDosMinutos, instanteDeBrasilia, juntarComE, minutosDaHora, terminaNoDiaSeguinte,
} from './agendaPresencial';
import { type LinhaDeLembrete, minutosDaLinha, rotuloDaUnidade } from './antecedenciaDoLembrete';
import { dataDaTela, diaDaSemanaIso } from './formatos';
import { textoDoIntervalo } from './horarioDaAgenda';

const MINUTOS_DO_DIA = 24 * 60;
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Terça", "Sábado". */
export const diaDaSemanaCurto = (iso: string): string => maiuscula(DIAS_DA_SEMANA_POR_EXTENSO[diaDaSemanaIso(iso) - 1].split('-')[0]);

/** "Terça, 29 de dezembro"; `curta` (celular), "Ter., 29 de dez."; fora do ano corrente, com o ano. */
export function diaDaLinha(iso: string, hoje: string, curta = false): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const semana = diaDaSemanaCurto(iso);
  const doAno = ano === Number(hoje.slice(0, 4)) ? '' : ` de ${ano}`;
  return curta ? `${semana.slice(0, 3)}., ${dia} de ${MESES_CURTOS[mes - 1]}${doAno}` : `${semana}, ${dia} de ${nomeDoMes(mes)}${doAno}`;
}

interface QuandoDoFormulario { data: string; hora: string; duracao: string; diaInteiro?: boolean }

/** A linha do horário fechada: "Terça, 29 de dezembro · 09:00 – 10:00", "… · Dia inteiro" ou o que falta. */
export function resumoDoHorario(f: QuandoDoFormulario, hoje: string, curta = false): string {
  const iso = dataDaTela(f.data);
  const dia = iso ? diaDaLinha(iso, hoje, curta) : 'Falta a data';
  if (f.diaInteiro) return `${dia} · Dia inteiro`;
  const fim = fimDaHora(f.hora, f.duracao);
  if (!fim) return `${dia} · ${minutosDaHora(f.hora) === null ? 'falta o início' : 'falta o fim'}`;
  return `${dia} · ${textoDoIntervalo(f.hora, fim)}${terminaNoDiaSeguinte(f.hora, f.duracao) ? ', dia seguinte' : ''}`;
}

/** "30 minutos antes", "30 minutos e 1 dia antes"; `null` sem notificação. O número ainda inválido não entra. */
export function resumoDasNotificacoes(lembretes: readonly LinhaDeLembrete[]): string | null {
  if (!lembretes.length) return null;
  const validos = lembretes.filter((l) => (minutosDaLinha(l) ?? 0) > 0);
  return validos.length ? `${juntarComE(validos.map((l) => `${Number(l.valor)} ${rotuloDaUnidade(l.unidade, l.valor)}`))} antes` : 'Informe a antecedência';
}

/** Quem recebe a notificação do compromisso; o evento pessoal é sempre "Só para você". */
export const quemRecebe = (alunos: number, responsavelEhVoce: boolean): string =>
  `Para ${alunos > 1 ? 'os alunos' : 'o aluno'} e para ${responsavelEhVoce ? 'você' : 'o responsável'}`;

/** O local e o link da chamada numa linha só; `null` com os dois vazios. */
export function resumoDoLocal(local: string, link = ''): { valor: string; detalhe: string | null } | null {
  const [l, k] = [local.trim(), link.trim()];
  if (!l && !k) return null;
  return l ? { valor: l, detalhe: k ? 'Com link da chamada' : null } : { valor: 'Link da chamada', detalhe: k.replace(/^https?:\/\//i, '') };
}

/** O dia e os minutos que o formulário ocupa numa grade, até a meia-noite; `null` com dia inteiro ou horário incompleto. */
export function faixaDoFormulario(f: QuandoDoFormulario): FaixaDaGrade | null {
  const data = dataDaTela(f.data);
  const inicio = minutosDaHora(f.hora);
  const duracao = /^\d+$/.test(f.duracao.trim()) ? Number(f.duracao) : 0;
  return !data || f.diaInteiro || inicio === null || duracao <= 0 ? null : { data, inicio, fim: Math.min(MINUTOS_DO_DIA, inicio + duracao) };
}

/** A faixa escolhida na grade no formato do formulário. */
export const horarioDaFaixa = (f: FaixaDaGrade): { hora: string; duracao: string } => ({ hora: horaDosMinutos(f.inicio), duracao: String(f.fim - f.inicio) });

/** A chave do item em criação (ou em edição) no dia da pessoa. */
export const CHAVE_DO_NOVO = 'novo';

/** O nome do item em criação: os alunos, o título ou "Novo compromisso" e "Novo evento" enquanto faltam. */
export function nomeDoRascunho(tipo: TipoDaCriacao, alunoIds: readonly string[], nomes: Readonly<Record<string, string>>, titulo: string): string {
  if (tipo === 'evento') return titulo.trim() || 'Novo evento';
  return alunoIds.length > 1 ? `${alunoIds.length} alunos` : alunoIds.length ? nomes[alunoIds[0]] ?? 'Aluno' : 'Novo compromisso';
}

/** O que está no formulário como um item da grade: o mesmo bloco dos outros, com a cor da agenda dele. */
export function itemDoRascunho(p: { tipo: TipoDaCriacao; faixa: FaixaDaGrade; compromisso: FormularioDoCompromisso; evento: FormularioDoEvento;
  nomes: Readonly<Record<string, string>>; agendas: readonly Pick<AgendaPessoal, 'id' | 'cor'>[] }): ItemDoCalendario {
  const { data, inicio, fim } = p.faixa;
  const horas = { hora: horaDosMinutos(inicio), horaFim: horaDosMinutos(fim) };
  const quando = { data, ...horas, inicio: instanteDeBrasilia(data, horas.hora), fim: new Date(Date.parse(instanteDeBrasilia(data, '00:00')) + fim * 60_000).toISOString() };
  if (p.tipo === 'evento') {
    return { ...itemDeEvento({ ...quando, eventoId: CHAVE_DO_NOVO, agendaId: p.evento.agendaId, dataOriginal: data, diaInteiro: false, titulo: nomeDoRascunho('evento', [], {}, p.evento.titulo),
      local: null, descricao: null, recorrente: false, lembretesMinutos: [] }, p.agendas), chave: CHAVE_DO_NOVO };
  }
  const ids = p.compromisso.alunoIds;
  const participantes = (ids.length ? ids : [CHAVE_DO_NOVO])
    .map((id) => ({ id, nome: ids.length ? p.nomes[id] ?? 'Aluno' : 'Novo compromisso', situacao: 'AGENDADO' as const }));
  return { ...itemDeCompromisso({ ...quando, id: CHAVE_DO_NOVO, responsavelId: null, responsavelNome: null, duracaoMinutos: fim - inicio, local: null, observacao: null, cancelado: false,
    participantes, versao: 0, serieId: null, ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [], tipo: p.compromisso.tipo }), chave: CHAVE_DO_NOVO };
}

/**
 * A frase embaixo do dia da pessoa; `null` enquanto o dia carrega. Do dia de outro responsável só se conhecem os compromissos:
 * ali não se promete "livre". Com quem cruza; o horário e o "dá para salvar" já estão no aviso ao lado dos campos.
 */
export function situacaoDoHorario(p: { comData: boolean; comPessoa: boolean; lido: boolean; diaInteiro: boolean; faixa: FaixaDaGrade | null;
  cruza: readonly ItemDoCalendario[]; ehVoce: boolean; arrasta: boolean }): { tom: 'livre' | 'ocupado' | 'neutro'; texto: string } | null {
  if (!p.comData) return { tom: 'neutro', texto: 'Informe a data para ver o dia.' };
  if (!p.comPessoa) return { tom: 'neutro', texto: 'Escolha o responsável para ver o dia dele.' };
  if (!p.lido) return null;
  if (p.diaInteiro) return { tom: 'neutro', texto: 'Ocupa o dia inteiro.' };
  if (!p.faixa) return { tom: 'neutro', texto: 'Informe o horário para marcar no dia.' };
  const arraste = p.arrasta ? ' Arraste para mudar.' : '';
  const [um, ...outros] = p.cruza;
  if (outros.length) return { tom: 'ocupado', texto: `Cruza com ${p.cruza.length} itens deste dia.${arraste}` };
  // O título do compromisso em grupo são todos os nomes (até 20): aqui, a contagem, como no bloco.
  const alunos = um?.fonte.origem === 'COMPROMISSO' ? um.fonte.compromisso.participantes.length : 0;
  if (um) return { tom: 'ocupado', texto: `Cruza com ${alunos > 1 ? `${alunos} alunos` : um.titulo}.${arraste}` };
  return { tom: 'livre', texto: `${p.ehVoce ? 'Horário livre.' : 'Nenhum compromisso neste horário.'}${arraste}` };
}
