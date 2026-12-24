import type {
  DadosDaRegra, EntregaDeAutomacao, EventoDaAutomacao, ModoDaAutomacao, NaoRecebe, PublicoDaAutomacao, RegraDeAutomacao, SituacaoDaEntrega,
} from '../api/automacoes';
import { dataParaTela } from './formatos';

/** Regra pura das Automações (passo 3A). A API valida tudo de novo; aqui é a tela e a prévia. */

export const MAXIMO_DO_TEXTO = 500;
export const MAXIMO_DA_MENSAGEM = 1000;
export const NOME_DO_TESTE = 'Ana';

export const EVENTOS: readonly { valor: EventoDaAutomacao; rotulo: string }[] = [
  { valor: 'SEM_TREINO', rotulo: 'Sem treinar' },
  { valor: 'BOAS_VINDAS', rotulo: 'Primeiro acesso ao app' },
  { valor: 'TREINO_CONCLUIDO', rotulo: 'Treino concluído' },
  { valor: 'PERGUNTA_SEMANAL', rotulo: 'Pergunta semanal' },
  { valor: 'ANIVERSARIO', rotulo: 'Aniversário' },
];

export const MODOS: readonly { valor: ModoDaAutomacao; titulo: string; descricao: string }[] = [
  {
    valor: 'REVISAR', titulo: 'Eu reviso antes',
    descricao: 'Aviso privado só à equipe, com rascunho. O aluno só recebe o que alguém enviar.',
  },
  { valor: 'AUTOMATICO', titulo: 'Envia sozinho', descricao: 'Envio automático, com o texto que você aprova ao ligar.' },
];

/** O único canal das automações. WhatsApp é contato à mão, na revisão. */
export const CANAL = 'Mensagem no app. O celular só avisa "Nova mensagem" se o aluno permitir notificações.';

export const PUBLICOS: readonly { valor: PublicoDaAutomacao; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos' },
  { valor: 'TAG', rotulo: 'Uma turma' },
  { valor: 'ALUNOS', rotulo: 'Alunos escolhidos' },
];

export const DIAS_DA_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'].map((nome, i) => ({
  valor: i + 1,
  rotulo: nome.charAt(0).toUpperCase() + nome.slice(1),
}));

/** O servidor só envia das 8h às 21h (Brasília). */
export const HORAS = Array.from({ length: 13 }, (_, i) => ({ valor: i + 8, rotulo: `${i + 8}h` }));

export interface Rascunho {
  nome: string;
  evento: EventoDaAutomacao;
  /** Texto do campo. */
  dias: string;
  diaDaSemana: number;
  hora: number;
  modo: ModoDaAutomacao;
  publico: PublicoDaAutomacao;
  tagId: string | null;
  alunos: string[];
  texto: string;
}

const VAZIA: Rascunho = {
  nome: '', evento: 'SEM_TREINO', dias: '7', diaDaSemana: 5, hora: 9, modo: 'REVISAR', publico: 'TODOS', tagId: null, alunos: [], texto: '',
};

export type ChaveDoModelo = 'ausencia' | 'retorno' | 'boas-vindas' | 'elogio' | 'semanal' | 'aniversario' | 'zero';
export interface ModeloDeAutomacao { chave: ChaveDoModelo; rotulo: string; frase: string; rascunho: Rascunho }

export const MODELOS: readonly ModeloDeAutomacao[] = [
  {
    chave: 'ausencia', rotulo: 'Aluno sumido', frase: '7 dias sem treinar. Você revisa antes de enviar',
    rascunho: {
      ...VAZIA, nome: 'Aluno sem treinar',
      texto: 'Oi, {primeiro_nome}! Não vi treino seu nos últimos {dias} dias. Está tudo bem? Me conta se posso ajustar alguma coisa.',
    },
  },
  {
    chave: 'retorno', rotulo: 'Chamar de volta', frase: '14 dias sem treinar. Envia sozinho',
    rascunho: {
      ...VAZIA, nome: 'Chamar de volta', dias: '14', modo: 'AUTOMATICO',
      texto: 'Oi, {primeiro_nome}! Sentimos sua falta. Quando quiser voltar, é só abrir o app.',
    },
  },
  {
    chave: 'boas-vindas', rotulo: 'Boas-vindas', frase: 'No primeiro acesso ao app',
    rascunho: {
      ...VAZIA, nome: 'Boas-vindas', evento: 'BOAS_VINDAS', modo: 'AUTOMATICO',
      texto: 'Oi, {primeiro_nome}! Que bom ter você aqui na {consultoria}. Qualquer dúvida, é só responder por aqui.',
    },
  },
  {
    chave: 'elogio', rotulo: 'Elogio por treino', frase: 'Quando ele conclui um treino',
    rascunho: {
      ...VAZIA, nome: 'Treino concluído', evento: 'TREINO_CONCLUIDO', modo: 'AUTOMATICO',
      texto: 'Boa, {primeiro_nome}! Treino concluído. Continue assim.',
    },
  },
  {
    chave: 'semanal', rotulo: 'Pergunta da semana', frase: 'Toda sexta, às 18h',
    rascunho: {
      ...VAZIA, nome: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', modo: 'AUTOMATICO', hora: 18,
      texto: '{primeiro_nome}, como foi sua semana de treino? Responda por aqui: só a equipe vê.',
    },
  },
  {
    chave: 'aniversario', rotulo: 'Aniversário', frase: 'No dia do aniversário',
    rascunho: {
      ...VAZIA, nome: 'Aniversário', evento: 'ANIVERSARIO', modo: 'AUTOMATICO',
      texto: 'Feliz aniversário, {primeiro_nome}! Um abraço da equipe {consultoria}.',
    },
  },
  // Sem mensagem: é o único que não salva como abre.
  { chave: 'zero', rotulo: 'Do zero', frase: 'Você escolhe tudo', rascunho: { ...VAZIA, nome: nomeDoEvento(VAZIA.evento) } },
];

export function nomeDoEvento(evento: EventoDaAutomacao): string {
  return EVENTOS.find((e) => e.valor === evento)!.rotulo;
}

/** No "Do zero" o nome sugerido segue o evento até a pessoa escrever o dela. */
export function comEvento(r: Rascunho, evento: EventoDaAutomacao, doZero: boolean): Rascunho {
  const sugerido = !r.nome.trim() || r.nome === nomeDoEvento(r.evento);
  return { ...r, evento, nome: doZero && sugerido ? nomeDoEvento(evento) : r.nome };
}

export const rascunhoVazio = (): Rascunho => ({ ...VAZIA, alunos: [] });

export function rascunhoDaRegra(r: RegraDeAutomacao): Rascunho {
  return {
    nome: r.nome, evento: r.evento, dias: String(r.dias ?? VAZIA.dias), diaDaSemana: r.diaDaSemana ?? VAZIA.diaDaSemana, hora: r.hora,
    modo: r.modo, publico: r.publico, tagId: r.tagId, alunos: [...r.alunos], texto: r.texto,
  };
}

/** O problema do modelo (as mesmas regras de `TextoDaAutomacao` na API) ou `null`. */
export function problemaDoTexto(texto: string, evento: EventoDaAutomacao): string | null {
  const t = texto.trim();
  if (!t) return 'Escreva a mensagem.';
  if (t.length > MAXIMO_DO_TEXTO) return `Use até ${MAXIMO_DO_TEXTO} caracteres.`;
  if (/[<>]/.test(t)) return 'Não use < nem >.';
  if (evento !== 'SEM_TREINO' && t.includes('{dias}')) return '{dias} só vale para quem está sem treinar.';
  if (/[{}]/.test(t.replace(/\{(primeiro_nome|consultoria|dias)\}/g, ''))) return 'Use só {primeiro_nome}, {consultoria} e {dias}.';
  return null;
}

/** Os códigos da mensagem com o nome do botão que os coloca no texto; `{dias}` só vale em "Sem treinar". */
export function codigosDaMensagem(evento: EventoDaAutomacao): { rotulo: string; codigo: string }[] {
  return [
    { rotulo: 'Primeiro nome', codigo: '{primeiro_nome}' },
    { rotulo: 'Consultoria', codigo: '{consultoria}' },
    ...(evento === 'SEM_TREINO' ? [{ rotulo: 'Dias sem treinar', codigo: '{dias}' }] : []),
  ];
}

/** Coloca `codigo` no lugar do trecho selecionado (ou no cursor) e diz onde o cursor fica. */
export function inserirNoTexto(texto: string, codigo: string, inicio: number, fim: number): { texto: string; cursor: number } {
  return { texto: texto.slice(0, inicio) + codigo + texto.slice(fim), cursor: inicio + codigo.length };
}

/** A mensagem como um aluno fictício a receberia (teste sem enviar nada). */
export function previaDaMensagem(texto: string, consultoria: string | null | undefined, dias: string): string {
  const trocas: Record<string, string> = { primeiro_nome: NOME_DO_TESTE, consultoria: consultoria?.trim() || 'sua consultoria', dias: dias.trim() || '7' };
  return texto.trim().replace(/\{(primeiro_nome|consultoria|dias)\}/g, (_, chave: string) => trocas[chave]);
}

/** Numa automação ligada, salvar uma destas mudanças a desliga (o mesmo critério do `salvar` da API). */
export function salvarDesliga(antes: Rascunho, depois: Rascunho): boolean {
  const alcance = (r: Rascunho) => JSON.stringify([
    r.modo, r.publico, r.publico === 'TAG' ? r.tagId : null, r.publico === 'ALUNOS' ? [...r.alunos].sort() : null,
    r.evento === 'SEM_TREINO' ? Number(r.dias) : null, r.texto.trim(),
  ]);
  return alcance(antes) !== alcance(depois);
}

export type CampoDaRegra = 'nome' | 'dias' | 'tagId' | 'alunos' | 'texto';

/** O corpo da API, ou o primeiro erro de cada campo. */
export function corpoDaRegra(r: Rascunho, versao: number | null): { corpo: DadosDaRegra } | { erros: Partial<Record<CampoDaRegra, string>> } {
  const erros: Partial<Record<CampoDaRegra, string>> = {};
  const nome = r.nome.trim();
  if (!nome) erros.nome = 'Dê um nome à automação.';
  const dias = /^\d{1,3}$/.test(r.dias.trim()) ? Number(r.dias.trim()) : NaN;
  if (r.evento === 'SEM_TREINO' && !(dias >= 1 && dias <= 365)) erros.dias = 'Informe de 1 a 365 dias.';
  if (r.publico === 'TAG' && !r.tagId) erros.tagId = 'Escolha uma turma.';
  if (r.publico === 'ALUNOS' && r.alunos.length === 0) erros.alunos = 'Escolha pelo menos um aluno.';
  if (r.publico === 'ALUNOS' && r.alunos.length > 500) erros.alunos = 'Escolha até 500 alunos.';
  const problema = problemaDoTexto(r.texto, r.evento);
  if (problema) erros.texto = problema;
  if (Object.keys(erros).length) return { erros };
  return {
    corpo: {
      nome, evento: r.evento, dias: r.evento === 'SEM_TREINO' ? dias : null, diaDaSemana: r.evento === 'PERGUNTA_SEMANAL' ? r.diaDaSemana : null,
      hora: r.hora, modo: r.modo, publico: r.publico, tagId: r.publico === 'TAG' ? r.tagId : null,
      alunos: r.publico === 'ALUNOS' ? r.alunos : [], texto: r.texto.trim(), versao,
    },
  };
}

export function textoDoEvento(r: Pick<RegraDeAutomacao, 'evento' | 'dias' | 'diaDaSemana'>): string {
  if (r.evento === 'SEM_TREINO') return r.dias === 1 ? '1 dia sem treinar' : `${r.dias} dias sem treinar`;
  if (r.evento === 'PERGUNTA_SEMANAL') return `Toda semana: ${DIAS_DA_SEMANA[(r.diaDaSemana ?? 1) - 1].rotulo.toLowerCase()}`;
  return nomeDoEvento(r.evento);
}

const publicoPorExtenso = (publico: PublicoDaAutomacao, turma: string, alunos: number) => (publico === 'TODOS' ? 'todos os alunos ativos'
  : publico === 'TAG' ? `turma ${turma}` : alunos === 1 ? '1 aluno' : `${alunos} alunos`);
const modoPorExtenso = (modo: ModoDaAutomacao) => (modo === 'REVISAR' ? 'você revisa antes' : 'envia sozinho');

/** O resumo embaixo da prévia, com o que já dá para dizer: campo por preencher vira o que falta escolher. */
export function resumoDoRascunho(r: Rascunho, turma?: string | null): [quando: string, paraQuem: string, comoSai: string] {
  const dias = Number(r.dias);
  const quando: Record<EventoDaAutomacao, string> = {
    SEM_TREINO: dias >= 1 ? textoDoEvento({ evento: 'SEM_TREINO', dias, diaDaSemana: null }) : 'informe os dias sem treinar',
    BOAS_VINDAS: 'no primeiro acesso ao app',
    TREINO_CONCLUIDO: 'quando ele conclui um treino',
    PERGUNTA_SEMANAL: `${r.diaDaSemana > 5 ? 'todo' : 'toda'} ${DIAS_DA_SEMANA[r.diaDaSemana - 1].rotulo.toLowerCase()}`,
    ANIVERSARIO: 'no dia do aniversário',
  };
  const paraQuem = r.publico === 'TAG' && !r.tagId ? 'escolha a turma'
    : r.publico === 'ALUNOS' && !r.alunos.length ? 'escolha os alunos'
      : publicoPorExtenso(r.publico, turma ?? 'escolhida', r.alunos.length);
  return [`Quando: ${quando[r.evento]}, a partir das ${r.hora}h`, `Para quem: ${paraQuem}`, `Como sai: ${modoPorExtenso(r.modo)}`];
}

/** "Quem recebe o quê e quando?": quem. */
export function quemRecebe(r: Pick<RegraDeAutomacao, 'publico' | 'alunos'>, turma?: string | null): string {
  if (r.publico === 'TODOS') return 'Todos os alunos ativos com acesso ao app';
  if (r.publico === 'TAG') return `Turma ${turma ?? 'removida'}`;
  return r.alunos.length === 1 ? '1 aluno escolhido' : `${r.alunos.length} alunos escolhidos`;
}

export function quandoRecebe(r: Pick<RegraDeAutomacao, 'evento' | 'dias' | 'diaDaSemana' | 'hora'>): string {
  return `${textoDoEvento(r)}, das ${r.hora}h às 21h (Brasília)`;
}

/** A linha de um dos próximos destinatários. */
export function quandoDoProximo(quando: string | null, evento: EventoDaAutomacao): string {
  if (quando) return evento === 'SEM_TREINO' ? `${dataParaTela(quando)}, se não treinar até lá` : dataParaTela(quando);
  return evento === 'BOAS_VINDAS' ? 'no primeiro acesso' : 'quando concluir um treino';
}

/** Singular e plural. */
const NAO_RECEBE: Record<NaoRecebe, [string, string]> = {
  SEM_ACESSO: ['sem acesso ao app', 'sem acesso ao app'],
  SEM_TREINO_PUBLICADO: ['sem treino publicado', 'sem treino publicado'],
  JA_AUSENTE: ['já está ausente (só a próxima ausência avisa)', 'já estão ausentes (só a próxima ausência avisa)'],
  JA_ENTROU: ['já entrou no app', 'já entraram no app'],
  VEIO_DA_IMPORTACAO: ['veio da importação (sem boas-vindas)', 'vieram da importação (sem boas-vindas)'],
  JA_RECEBEU: ['já tem este aviso', 'já têm este aviso'],
  SEM_NASCIMENTO: ['sem data de nascimento', 'sem data de nascimento'],
};

export const textoDeQuemFica = (motivo: NaoRecebe, total: number) => `${total} ${NAO_RECEBE[motivo][total === 1 ? 0 : 1]}`;

/** Por que não saiu e o que acontece depois; nulo quando foi enviada. */
export function motivoDaEntrega(e: Pick<EntregaDeAutomacao, 'situacao' | 'motivo'>): string | null {
  if (e.situacao === 'PENDENTE') return 'Rascunho: o aluno ainda não recebeu. Só sai se alguém enviar.';
  if (e.situacao === 'DESCARTADA') return 'Não enviada: a equipe descartou. Não há nova tentativa.';
  if (e.situacao === 'MANUAL') return 'Não enviada pelo app: o contato foi feito por fora. Não há nova tentativa.';
  if (e.situacao !== 'CANCELADA') return null;
  switch (e.motivo) {
    case 'VOLTOU_A_TREINAR': return 'Não enviada: o aluno voltou a treinar e a ausência foi encerrada. Uma nova ausência gera outro aviso.';
    case 'FORA_DO_PUBLICO': return 'Não enviada: o aluno saiu do público. Sem nova tentativa enquanto estiver fora.';
    case 'SEM_ACESSO': return 'Não enviada: o aluno está inativo ou sem acesso ao app. Sem nova tentativa enquanto estiver assim.';
    case 'REGRA_PAUSADA': return 'Não enviada: a automação foi pausada. Ao religar, só volta como rascunho, se ainda valer.';
    case 'REGRA_ALTERADA': return 'Não enviada: a automação mudou e foi desligada. Ao religar, só volta como rascunho, se ainda valer.';
    case 'SUBSTITUIDA': return 'Não enviada: a pergunta mais nova substituiu esta.';
    default: return 'Não enviada: cancelada antes do envio.';
  }
}

export const SITUACAO_DA_ENTREGA: Record<SituacaoDaEntrega, { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro' }> = {
  PENDENTE: { texto: 'Para revisar', tipo: 'atencao' },
  ENVIADA: { texto: 'Enviada', tipo: 'sucesso' },
  MANUAL: { texto: 'Contato feito por fora', tipo: 'neutro' },
  DESCARTADA: { texto: 'Descartada', tipo: 'neutro' },
  CANCELADA: { texto: 'Cancelada', tipo: 'neutro' },
  IGNORADA: { texto: 'Ignorada', tipo: 'neutro' },
};
