import type { Compromisso, CompromissoRequest } from '../api/agendaTipos';
import type { HorarioGoogleAgenda, ItensGoogleAgenda, MudancaGoogleAgenda, SituacaoGoogleAgenda } from '../api/tipos';
import type { ItemDoCalendario } from './agendaCalendario';
import { quandoPorExtenso, type QuandoDoItem, textoDoQuando } from './agendaItem';
import { horaDosMinutos, instanteDeBrasilia, minutosDaHora, pedidoNoHorario } from './agendaPresencial';

/** A página inicial do Google Agenda (o app não sabe qual conta está ligada, então não aponta para uma agenda). */
export const ENDERECO_DO_GOOGLE_AGENDA = 'https://calendar.google.com/';

/** Avisos curtos nos campos que vão para o Google como foram escritos. */
export const AVISO_NO_EVENTO = 'Vai para o Google Agenda como está. Evite nome de aluno e dado de saúde.';
/** O responsável pode ser outro membro, e a tela não sabe se ele ligou a conta dele. */
export const AVISO_NO_COMPROMISSO = 'Pode ir para o Google Agenda do responsável como está. Evite nome de aluno e dado de saúde.';

/** Ligada e sincronizando (a `FALHA_NO_ENVIO` continua ligada). */
export const estaLigada = (s: SituacaoGoogleAgenda | undefined): boolean => s === 'CONECTADA' || s === 'FALHA_NO_ENVIO';

/**
 * A linha "Google Agenda" junto das agendas, na Agenda. Sem resposta ainda não há situação (nunca um "Conectar" falso); com
 * falha no envio a conta segue ligada, mas só reconectando o que ficou para trás é reenviado.
 */
export function situacaoNaAgenda(situacao: SituacaoGoogleAgenda | undefined): { texto: string; tipo: 'neutro' | 'sucesso' | 'atencao' } | null {
  switch (situacao) {
    case undefined: return null;
    case 'CONECTADA': return { texto: 'Conectado', tipo: 'sucesso' };
    case 'DESCONECTADA': return { texto: 'Conectar', tipo: 'neutro' };
    case 'DESCONECTANDO': return { texto: 'Desconectando', tipo: 'neutro' };
    case 'NAO_TERMINOU': return { texto: 'A conexão não terminou', tipo: 'atencao' };
    default: return { texto: 'Precisa reconectar', tipo: 'atencao' };
  }
}

/** O que o cartão da conta mostra em cada situação: selo, texto e a ação (ou nenhuma, enquanto desliga). */
export function cartaoDaSituacao(situacao: SituacaoGoogleAgenda): {
  selo: string;
  tipo: 'neutro' | 'sucesso' | 'atencao';
  texto: string;
  acao: 'conectar' | 'desconectar' | null;
  /** O rótulo do botão de conectar. */
  rotulo: string;
} {
  const rotulo = 'Conectar ao Google';
  switch (situacao) {
    case 'CONECTADA':
      return { selo: 'Conectada', tipo: 'sucesso', texto: 'A sua agenda daqui e a agenda “Overtraining” do Google andam juntas.', acao: 'desconectar', rotulo };
    case 'DESCONECTANDO':
      return { selo: 'Desconectando', tipo: 'neutro', texto: 'Já paramos de enviar. Falta o Google confirmar; depois disso você pode conectar de novo.', acao: null, rotulo };
    case 'FALHA_NO_ENVIO':
      return { selo: 'Com falha', tipo: 'atencao', texto: 'Algum item da sua agenda não chegou ao Google depois de várias tentativas. Desconecte e conecte de novo para reenviar.', acao: 'desconectar', rotulo };
    case 'NAO_TERMINOU':
      return { selo: 'A conexão não terminou', tipo: 'atencao', texto: 'A autorização no Google não foi concluída.', acao: 'conectar', rotulo: 'Conectar de novo' };
    case 'REVOGADO':
      return { selo: 'Parou de sincronizar', tipo: 'atencao', texto: 'O acesso foi retirado no Google. Conecte de novo para voltar a sincronizar.', acao: 'conectar', rotulo };
    case 'AGENDA_APAGADA':
      return { selo: 'Parou de sincronizar', tipo: 'atencao', texto: 'A agenda “Overtraining” foi apagada no Google. Seus eventos continuam aqui.', acao: 'conectar', rotulo: 'Criar de novo' };
    default:
      return { selo: 'Não conectada', tipo: 'neutro', texto: 'Ligue a sua conta para ver no Google seus compromissos, eventos pessoais e retornos de interessados.', acao: 'conectar', rotulo };
  }
}

type Parametro = string | string[] | undefined;
const um = (v: Parametro) => (Array.isArray(v) ? v[0] : v) || undefined;

/** O que o Google devolveu no endereço: o pedido a concluir, o motivo da recusa (só o formato que a API aceita) ou nada. */
export function retornoDoGoogle(p: { code?: Parametro; state?: Parametro; error?: Parametro }): { codigo: string; estado: string } | { recusa: string } | null {
  const erro = um(p.error);
  if (erro) return { recusa: /^[a-z_]{1,33}$/.test(erro) ? erro : 'desconhecido' };
  const codigo = um(p.code);
  const estado = um(p.state);
  return codigo && estado ? { codigo, estado } : null;
}

// ---- "Mudou no Google" ----

/** O horário do Google como o app escreve: sem hora é dia inteiro, menos no retorno, que só tem o dia. */
export function quandoDe(h: HorarioGoogleAgenda, retorno: boolean): QuandoDoItem {
  const inicio = h.hora === null ? null : minutosDaHora(h.hora);
  return { data: h.data, diaInteiro: !retorno && h.hora === null, hora: h.hora, horaFim: inicio === null || h.duracaoMinutos === null ? null : horaDosMinutos(inicio + h.duracaoMinutos) };
}

/** Uma linha do antes e depois; `falado` diz o horário por extenso ao leitor de tela. */
export interface LinhaDaMudanca { rotulo: string; antes: string; depois: string; falado: string }

/** Só o que mudou: o horário (no retorno, o dia) e o local. Vazio quando foi apagado no Google. */
export function linhasDaMudanca(m: MudancaGoogleAgenda, hoje: string): LinhaDaMudanca[] {
  if (!m.depois) return [];
  const retorno = m.origem === 'RETORNO';
  const [a, d] = [quandoDe(m.antes, retorno), quandoDe(m.depois, retorno)];
  const linhas: LinhaDaMudanca[] = [];
  if (textoDoQuando(a, hoje) !== textoDoQuando(d, hoje)) {
    linhas.push({
      rotulo: retorno ? 'Dia' : 'Horário', antes: textoDoQuando(a, hoje), depois: textoDoQuando(d, hoje),
      falado: `De ${quandoPorExtenso(a, hoje).toLowerCase()} para ${quandoPorExtenso(d, hoje).toLowerCase()}`,
    });
  }
  if ((m.antes.local ?? '') !== (m.depois.local ?? '')) {
    const [antes, depois] = [m.antes.local || 'Sem local', m.depois.local || 'Sem local'];
    linhas.push({ rotulo: 'Local', antes, depois, falado: `Local: de ${antes} para ${depois}` });
  }
  return linhas;
}

/** O pedido de "Aplicar no app" no compromisso, ou por que o app não aceita o que está no Google. */
export function aplicacaoDaMudanca(c: Compromisso, depois: HorarioGoogleAgenda, comObservacao: boolean): { pedido: CompromissoRequest; motivo: null } | { pedido: null; motivo: string } {
  if (depois.hora === null || depois.duracaoMinutos === null) {
    return { pedido: null, motivo: 'No Google virou dia inteiro, e o compromisso precisa de horário. Acerte por lá ou mantenha como está.' };
  }
  const { pedido, erros } = pedidoNoHorario(c, { data: depois.data, hora: depois.hora, duracaoMinutos: depois.duracaoMinutos, local: depois.local }, comObservacao);
  if (pedido) return { pedido, motivo: null };
  if (erros.duracao) return { pedido: null, motivo: `O app não aceita esta duração. ${erros.duracao} Acerte no Google ou mantenha como está.` };
  return { pedido: null, motivo: `O app não aceita esta mudança: ${Object.values(erros)[0] ?? 'confira o compromisso na Agenda.'}` };
}

/** Quem fica sabendo ao aplicar (a API não avisa de horário que já passou nem de troca só do local). */
export function avisoAoAplicar(c: Pick<Compromisso, 'participantes' | 'serieId'>, m: MudancaGoogleAgenda, agora: Date): string {
  const { antes, depois } = m;
  if (!depois || depois.hora === null) return '';
  const remarca = antes.data !== depois.data || antes.hora !== depois.hora || antes.duracaoMinutos !== depois.duracaoMinutos;
  const fim = Date.parse(instanteDeBrasilia(depois.data, depois.hora)) + (depois.duracaoMinutos ?? 0) * 60_000;
  const varios = c.participantes.length > 1;
  const quem = !remarca ? 'Só o local muda: ninguém recebe aviso.'
    : fim <= agora.getTime() ? 'O novo horário já passou: ninguém recebe aviso.'
      : `Ao aplicar, ${varios ? 'os alunos recebem' : 'o aluno recebe'} o aviso da remarcação.`;
  return c.serieId ? `${quem} Os outros da série ficam como estão.` : quem;
}

/** "1 mudança feita no Google espera a sua decisão." */
export const textoDasPendencias = (n: number): string =>
  (n === 1 ? '1 mudança feita no Google espera a sua decisão.' : `${n} mudanças feitas no Google esperam a sua decisão.`);

// ---- Itens da Agenda ----

/** Marca os itens que estão no Google (`GET /agenda/google/itens`); sem a resposta, a lista volta como está. */
export function marcarDoGoogle<T extends Pick<ItemDoCalendario, 'refId' | 'google'>>(itens: T[], doGoogle: ItensGoogleAgenda | null | undefined): T[] {
  if (!doGoogle || (!doGoogle.sincronizados.length && !doGoogle.somenteNoGoogle.length)) return itens;
  const [juntos, soLa] = [new Set(doGoogle.sincronizados), new Set(doGoogle.somenteNoGoogle)];
  return itens.map((i) => (i.refId === null ? i : soLa.has(i.refId) ? { ...i, google: 'SO_LA' as const } : juntos.has(i.refId) ? { ...i, google: 'SINCRONIZADO' as const } : i));
}
