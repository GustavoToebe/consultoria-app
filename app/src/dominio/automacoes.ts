import type {
  DadosDaRegra, EntregaDeAutomacao, EventoDaAutomacao, ModoDaAutomacao, NaoRecebe, PublicoDaAutomacao, RegraDeAutomacao, SituacaoDaEntrega,
} from '../api/automacoes';
import { dataParaTela } from './formatos';

/** Regra pura das Automações (passo 3A). A API valida tudo de novo; aqui é a tela e a prévia. */

export const MAXIMO_DO_TEXTO = 500;
export const MAXIMO_DA_MENSAGEM = 1000;
export const NOME_DO_TESTE = 'Ana';

export const EVENTOS: readonly { valor: EventoDaAutomacao; rotulo: string }[] = [
  { valor: 'SEM_TREINO', rotulo: 'Sem treinar há alguns dias' },
  { valor: 'BOAS_VINDAS', rotulo: 'Primeiro acesso ao app' },
  { valor: 'TREINO_CONCLUIDO', rotulo: 'Treino concluído' },
  { valor: 'PERGUNTA_SEMANAL', rotulo: 'Pergunta semanal' },
  { valor: 'ANIVERSARIO', rotulo: 'Aniversário' },
];

export const MODOS: readonly { valor: ModoDaAutomacao; titulo: string; descricao: string }[] = [
  {
    valor: 'REVISAR', titulo: 'Rascunho para revisar',
    descricao: 'Aviso privado só para a equipe, com o texto sugerido. O aluno não recebe nada até alguém enviar.',
  },
  { valor: 'AUTOMATICO', titulo: 'Envio automático', descricao: 'Sai sozinho com o texto da mensagem, que você aprova ao ligar.' },
];

/** O único canal das automações. WhatsApp é contato à mão, na revisão. */
export const CANAL = 'Mensagem no app. O celular só avisa "Nova mensagem" se o aluno permitir notificações.';

export const PUBLICOS: readonly { valor: PublicoDaAutomacao; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos os alunos ativos' },
  { valor: 'TAG', rotulo: 'Uma turma (tag)' },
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

export const MODELOS: readonly { chave: string; rotulo: string; rascunho: Rascunho }[] = [
  {
    chave: 'ausencia', rotulo: 'Aluno sem treinar (revisar)',
    rascunho: {
      ...VAZIA, nome: 'Aluno sem treinar',
      texto: 'Oi, {primeiro_nome}! Não vi treino seu nos últimos {dias} dias. Está tudo bem? Me conta se posso ajustar alguma coisa.',
    },
  },
  {
    chave: 'boas-vindas', rotulo: 'Boas-vindas',
    rascunho: {
      ...VAZIA, nome: 'Boas-vindas', evento: 'BOAS_VINDAS', modo: 'AUTOMATICO',
      texto: 'Oi, {primeiro_nome}! Que bom ter você aqui na {consultoria}. Qualquer dúvida, é só responder por aqui.',
    },
  },
  {
    chave: 'elogio', rotulo: 'Elogio por treino',
    rascunho: {
      ...VAZIA, nome: 'Treino concluído', evento: 'TREINO_CONCLUIDO', modo: 'AUTOMATICO',
      texto: 'Boa, {primeiro_nome}! Treino concluído. Continue assim.',
    },
  },
  {
    chave: 'retorno', rotulo: 'Chamar de volta',
    rascunho: {
      ...VAZIA, nome: 'Chamar de volta', dias: '14', modo: 'AUTOMATICO',
      texto: 'Oi, {primeiro_nome}! Sentimos sua falta. Quando quiser voltar, é só abrir o app.',
    },
  },
  {
    chave: 'semanal', rotulo: 'Pergunta da semana',
    rascunho: {
      ...VAZIA, nome: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', modo: 'AUTOMATICO', hora: 18,
      texto: '{primeiro_nome}, como foi sua semana de treino? Responda por aqui: só a equipe vê.',
    },
  },
  {
    chave: 'aniversario', rotulo: 'Aniversário',
    rascunho: {
      ...VAZIA, nome: 'Aniversário', evento: 'ANIVERSARIO', modo: 'AUTOMATICO',
      texto: 'Feliz aniversário, {primeiro_nome}! Um abraço da equipe {consultoria}.',
    },
  },
];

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
  return EVENTOS.find((e) => e.valor === r.evento)!.rotulo;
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
