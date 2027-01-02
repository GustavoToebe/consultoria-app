/**
 * Janela única de criação da Agenda (agenda: criar unificado, 23/11; `docs/planos/agenda-criar-unificado.md`): o segmento
 * "Compromisso com aluno | Evento pessoal", o início sugerido (o fim aparece desde o começo), a duração escrita ao lado do
 * fim, o que falta para salvar, o que a troca de tipo leva de um formulário ao outro e a dica do estado vazio da grade. Tudo puro: a tela só chama.
 */
import { minutoDoDiaEmBrasilia, type VisaoDoCalendario } from './agendaCalendario';
import { DURACAO_PADRAO_DO_EVENTO, formularioDoEvento, type FormularioDoEvento, LIMITES_DO_EVENTO, SEM_REPETICAO_DO_EVENTO } from './agendaEvento';
import type { Compromisso, EventoDetalhe } from '../api/agendaTipos';
import {
  dataEmBrasilia, DURACAO_PADRAO, formularioDoCompromisso, type FormularioDoCompromisso, type Intervalo, LIMITES_COMPROMISSO, minutosDaHora, horaDosMinutos, terminaNoDiaSeguinte, textoDaDuracao,
} from './agendaPresencial';
import { somarDias } from './formatos';
import type { HorarioDeTrabalho } from './preferencias';

export type TipoDaCriacao = 'compromisso' | 'evento';

export const ROTULOS_DA_CRIACAO: Record<TipoDaCriacao, string> = { compromisso: 'Compromisso com aluno', evento: 'Evento pessoal' };
/** O título da janela pequena no PC (no celular é "Criar"). */
export const TITULOS_DA_CRIACAO: Record<TipoDaCriacao, string> = { compromisso: 'Novo compromisso', evento: 'Novo evento pessoal' };

/** Um formulário já preenchido que abre a janela grande: o "Duplicar". */
export interface RascunhoDaCriacao {
  tipo: TipoDaCriacao;
  /** Só o do outro tipo pode faltar: a janela o abre com o dia e a hora do que veio. */
  compromisso?: FormularioDoCompromisso;
  evento?: FormularioDoEvento;
  /** Nome de cada aluno escolhido. */
  nomes?: Readonly<Record<string, string>>;
}

/** Cópia avulsa do compromisso, sem quem cancelou (a não ser que todos tenham cancelado). */
export function copiaDoCompromisso(c: Compromisso): RascunhoDaCriacao {
  const ficaram = c.participantes.filter((p) => p.situacao !== 'CANCELADO');
  const alunos = ficaram.length ? ficaram : c.participantes;
  return {
    tipo: 'compromisso', nomes: Object.fromEntries(alunos.map((p) => [p.id, p.nome ?? 'Aluno'])),
    compromisso: { ...formularioDoCompromisso(c), alunoIds: alunos.map((p) => p.id) },
  };
}

/** Cópia avulsa do evento (ou da ocorrência aberta), sem a repetição da série. */
export const copiaDoEvento = (e: EventoDetalhe): RascunhoDaCriacao =>
  ({ tipo: 'evento', evento: { ...formularioDoEvento(e), repeticao: { ...SEM_REPETICAO_DO_EVENTO, dias: [] } } });

/** Passo do início sugerido: de meia em meia hora, como no Google Agenda. */
const PASSO_DO_INICIO_SUGERIDO = 30;
/** Quantos dias à frente a sugestão procura vaga quando hoje já não tem. */
const DIAS_PROCURADOS = 14;

export interface PedidoDeHorarioLivre {
  /** O dia pedido (AAAA-MM-DD). */
  data: string;
  hoje: string;
  /** 0 a 1439, no relógio de Brasília. */
  minutoDeAgora: number;
  duracao?: number;
  trabalho: HorarioDeTrabalho;
  /** O que a pessoa já tem marcado (instantes). */
  ocupados: readonly Intervalo[];
}

/**
 * O próximo horário livre dentro do expediente (22/12; às 22:57 sugeria 23:00). Hoje conta a partir de agora e, sem vaga, segue
 * pelos próximos dias; outro dia escolhido não muda (cheio, fica o começo do expediente e o aviso de conflito fala). O que foi
 * clicado ou arrastado na grade já traz a hora e não passa aqui.
 */
export function proximoHorarioLivre({ data, hoje, minutoDeAgora, duracao = DURACAO_PADRAO, trabalho, ocupados }: PedidoDeHorarioLivre): { data: string; hora: string } {
  const vaga = (dia: string, desde: number): number | null => {
    const doDia = ocupados.filter((o) => dataEmBrasilia(o.inicio) <= dia && dataEmBrasilia(o.fim) >= dia).map((o) => ({
      de: dataEmBrasilia(o.inicio) < dia ? 0 : minutoDoDiaEmBrasilia(o.inicio), ate: dataEmBrasilia(o.fim) > dia ? 24 * 60 : minutoDoDiaEmBrasilia(o.fim),
    }));
    for (let m = Math.ceil(desde / PASSO_DO_INICIO_SUGERIDO) * PASSO_DO_INICIO_SUGERIDO; m + duracao <= trabalho.fim * 60; m += PASSO_DO_INICIO_SUGERIDO) {
      if (!doDia.some((o) => o.de < m + duracao && o.ate > m)) return m;
    }
    return null;
  };
  const inicio = trabalho.inicio * 60;
  if (data !== hoje) return { data, hora: horaDosMinutos(vaga(data, inicio) ?? inicio) };
  for (let i = 0; i <= DIAS_PROCURADOS; i += 1) {
    const dia = somarDias(hoje, i);
    const m = vaga(dia, i === 0 ? Math.max(inicio, minutoDeAgora) : inicio);
    if (m !== null) return { data: dia, hora: horaDosMinutos(m) };
  }
  return { data: somarDias(hoje, 1), hora: horaDosMinutos(inicio) };
}

/**
 * A duração escrita ao lado do fim: "1 h", "45 min"; passando da meia-noite, "1 h, termina no dia seguinte" e, no ponto, "1 h,
 * termina à meia-noite". Entrada inválida = `null`.
 */
export function textoDaDuracaoDoHorario(hora: string, duracao: string): string | null {
  const minutos = /^\d+$/.test(duracao.trim()) ? Number(duracao.trim()) : NaN;
  const inicio = minutosDaHora(hora);
  if (inicio === null || !(minutos > 0)) return null;
  const fim = terminaNoDiaSeguinte(hora, minutos) ? ', termina no dia seguinte' : inicio + minutos === 24 * 60 ? ', termina à meia-noite' : '';
  return `${textoDaDuracao(minutos)}${fim}`;
}

/**
 * O que falta preencher para salvar, na ordem da tela, ou `null`: é o motivo do "Salvar" desabilitado. Só o vazio trava; o
 * que foi digitado errado continua dando o erro no próprio campo.
 */
export function faltaParaSalvar(tipo: TipoDaCriacao, compromisso: FormularioDoCompromisso, evento: FormularioDoEvento): string | null {
  const f = tipo === 'compromisso' ? compromisso : evento;
  if (tipo === 'compromisso' && !compromisso.alunoIds.length) return 'Falta escolher o aluno';
  if (tipo === 'evento' && !evento.titulo.trim()) return 'Falta o título';
  if (!f.data.trim()) return 'Falta a data';
  const comHora = tipo === 'compromisso' || !evento.diaInteiro;
  if (comHora && !f.hora.trim()) return 'Falta o início';
  if (comHora && !f.duracao.trim()) return 'Falta um fim válido';
  return tipo === 'compromisso' && !compromisso.responsavelId ? 'Falta escolher o responsável' : null;
}

/** Duração que cabe nos limites do tipo; fora deles (ou inválida), a padrão dele. */
function duracaoQueCabe(duracao: string, limites: { duracaoMinima: number; duracaoMaxima: number }, padrao: number): { valor: string; coube: boolean } {
  const n = /^\d+$/.test(duracao.trim()) ? Number(duracao.trim()) : NaN;
  const coube = n >= limites.duracaoMinima && n <= limites.duracaoMaxima;
  return { valor: coube ? String(n) : String(padrao), coube };
}

/** Junta os nomes em português: "alunos", "alunos e repetição", "título, repetição e dia inteiro". */
function lista(nomes: readonly string[]): string {
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

export interface TrocaDeTipo {
  compromisso: FormularioDoCompromisso;
  evento: FormularioDoEvento;
  /** O que foi digitado no tipo de origem e o de destino não leva (vazio = nada); a tela avisa sem bloquear. */
  perdas: string[];
}

/**
 * A repetição do compromisso no evento. O compromisso não tem "Nunca": o "Depois de algumas vezes" sem número (o jeito como um
 * "Nunca" do evento chega nele, e o padrão) não apaga o término que o evento já tinha.
 */
function repeticaoDoEventoNaTroca(c: FormularioDoCompromisso['repeticao'], e: FormularioDoEvento['repeticao']): FormularioDoEvento['repeticao'] {
  return { ...c, fim: c.fim === 'VEZES' && !c.vezes.trim() ? e.fim : c.fim };
}

/**
 * Trocar o tipo no segmento: o destino recebe da origem o que os dois têm (data, início e fim, local, notificações, repetição e a observação,
 * que no evento se chama descrição); o resto do destino fica como estava (aluno, responsável, título, agenda). A
 * origem não muda: voltar ao tipo anterior mostra o que foi digitado nele. `comObservacao` = o compromisso tem o campo
 * (`ALUNO_SENSIVEL_ALTERAR`). Não migram e entram em `perdas` quando preenchidos: alunos, título, dia inteiro, a repetição sem fim (o compromisso exige um),
 * a duração acima do máximo do compromisso (volta a 1 h) e o texto que não cabe ou não tem campo no destino.
 */
export function trocarTipoDaCriacao(para: TipoDaCriacao, compromisso: FormularioDoCompromisso, evento: FormularioDoEvento,
  comObservacao: boolean): TrocaDeTipo {
  const perdas: string[] = [];
  if (para === 'evento') {
    const c = compromisso;
    if (c.alunoIds.length) perdas.push(c.alunoIds.length === 1 ? 'aluno' : 'alunos');
    if (c.linkChamada.trim()) perdas.push('link da chamada');
    const duracao = duracaoQueCabe(c.duracao, LIMITES_DO_EVENTO, DURACAO_PADRAO_DO_EVENTO);
    return {
      compromisso,
      evento: {
        ...evento, repeticao: repeticaoDoEventoNaTroca(c.repeticao, evento.repeticao), data: c.data, hora: c.hora, duracao: duracao.valor, local: c.local.slice(0, LIMITES_DO_EVENTO.local), lembretes: c.lembretes,
        descricao: comObservacao ? c.observacao.slice(0, LIMITES_DO_EVENTO.descricao) : evento.descricao,
      },
      perdas,
    };
  }
  const e = evento;
  if (e.titulo.trim()) perdas.push('título');
  const semFim = e.repeticao.tipo !== 'NENHUMA' && e.repeticao.fim === 'NUNCA';
  if (semFim) perdas.push('repetição sem fim');
  if (e.diaInteiro) perdas.push('dia inteiro');
  const duracao = duracaoQueCabe(e.duracao, LIMITES_COMPROMISSO, DURACAO_PADRAO);
  if (!e.diaInteiro && e.hora && !duracao.coube) perdas.push('duração');
  const descricao = e.descricao.trim();
  if (descricao && (!comObservacao || descricao.length > LIMITES_COMPROMISSO.observacao)) perdas.push('descrição');
  return {
    evento,
    compromisso: {
      ...compromisso, repeticao: { ...e.repeticao, fim: e.repeticao.fim === 'NUNCA' ? 'VEZES' : e.repeticao.fim }, data: e.data, hora: e.hora, duracao: duracao.valor, local: e.local.slice(0, LIMITES_COMPROMISSO.local), lembretes: e.lembretes,
      observacao: comObservacao ? e.descricao.slice(0, LIMITES_COMPROMISSO.observacao) : compromisso.observacao,
    },
    perdas,
  };
}

/** O aviso da troca para `para`, ou `null` sem perdas: "Fica só no compromisso: alunos e repetição." */
export function textoDasPerdas(para: TipoDaCriacao, perdas: readonly string[]): string | null {
  if (!perdas.length) return null;
  return `Fica só no ${para === 'evento' ? 'compromisso' : 'evento pessoal'}: ${lista(perdas)}.`;
}

/**
 * A dica no meio da grade vazia (Dia e Semana no PC). Só fala em clicar quando o clique num horário vazio cria de fato
 * (`podeCriarNoHorario`: web, grade e `AGENDA_ALTERAR`).
 */
export function dicaDaGradeVazia(visao: Extract<VisaoDoCalendario, 'dia' | 'semana'>, podeCriarNoHorario: boolean): string {
  const base = visao === 'dia' ? 'Nenhum compromisso neste dia.' : 'Nenhum compromisso nesta semana.';
  return podeCriarNoHorario ? `${base} Clique num horário para criar.` : base;
}

/**
 * O 422 da API no campo certo do editor: `fieldErrors` pelo nome do campo do pedido (`duracaoMinutos`, `titulo`...) vira o
 * erro do campo do formulário pelo `mapa`. Os de `lembretesMinutos` ficam de fora (têm conversão própria, por linha:
 * `errosDosLembretesDaApi`). `sobra` = algum campo que a tela não mostra: a mensagem também vai ao rodapé.
 */
export function errosDaApiNoFormulario<C extends string>(campos: Readonly<Record<string, string>>, mapa: Readonly<Record<string, C>>):
  { porCampo: Partial<Record<C, string>>; sobra: boolean } {
  const porCampo: Partial<Record<C, string>> = {};
  let sobra = false;
  for (const [campo, mensagem] of Object.entries(campos)) {
    if (campo.startsWith('lembretesMinutos')) continue;
    const alvo = Object.hasOwn(mapa, campo) ? mapa[campo] : undefined;
    if (alvo) porCampo[alvo] = mensagem;
    else sobra = true;
  }
  return { porCampo, sobra };
}
