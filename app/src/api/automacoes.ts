import { requisicao } from './cliente';

/**
 * Automações (passo 3A, `docs/planos/registro-e-acompanhamento-21-12.md`): avisos a partir do registro do aluno. Nada é enviado
 * sem uma regra criada e ligada pelo treinador. Texto de mensagem e de resposta nunca vai a log nem a cache.
 * Regras: `MARCA_ALTERAR` e ser Administrador. Caixa: `ALUNO_LER`, `ALUNO_SENSIVEL_LER` e `REGISTRO_LER`; enviar e responder,
 * também `REGISTRO_REAGIR`.
 */

export type EventoDaAutomacao = 'SEM_TREINO' | 'BOAS_VINDAS' | 'TREINO_CONCLUIDO' | 'PERGUNTA_SEMANAL' | 'ANIVERSARIO';
export type ModoDaAutomacao = 'REVISAR' | 'AUTOMATICO';
export type PublicoDaAutomacao = 'TODOS' | 'TAG' | 'ALUNOS';
export type SituacaoDaEntrega = 'PENDENTE' | 'ENVIADA' | 'MANUAL' | 'DESCARTADA' | 'CANCELADA' | 'IGNORADA';
/** Por que o aviso cancelado não foi enviado. */
export type MotivoDoNaoEnvio = 'VOLTOU_A_TREINAR' | 'FORA_DO_PUBLICO' | 'SEM_ACESSO' | 'REGRA_PAUSADA' | 'REGRA_ALTERADA' | 'SUBSTITUIDA';
export type FiltroDoHistorico = 'TODAS' | 'RESPOSTAS' | 'NAO_ENVIADAS';
export type NaoRecebe = 'SEM_ACESSO' | 'SEM_TREINO_PUBLICADO' | 'JA_AUSENTE' | 'JA_ENTROU' | 'VEIO_DA_IMPORTACAO' | 'JA_RECEBEU' | 'SEM_NASCIMENTO';

/** Prévia de quem recebe a seguir; `quando` nulo = depende do aluno. `itens` traz só os primeiros de `total`. */
export interface ProximosDestinatarios {
  itens: { alunoId: string; aluno: string; quando: string | null }[];
  total: number;
  fora: { motivo: NaoRecebe; total: number }[];
}

export interface DadosDaRegra {
  nome: string;
  evento: EventoDaAutomacao;
  dias: number | null;
  /** 1 = segunda ... 7 = domingo. */
  diaDaSemana: number | null;
  /** De 8 a 20, no horário de Brasília. */
  hora: number;
  modo: ModoDaAutomacao;
  publico: PublicoDaAutomacao;
  tagId: string | null;
  alunos: string[];
  texto: string;
  /** Nula ao criar. */
  versao: number | null;
}

export interface RegraDeAutomacao extends DadosDaRegra {
  id: string;
  ativa: boolean;
  versao: number;
  /** A última rodada desta regra falhou; a próxima tenta de novo. */
  falhouEm: string | null;
}

export interface RespostaDaConversa {
  id: string;
  doAluno: boolean;
  texto: string;
  criadaEm: string;
}

export interface EntregaDeAutomacao {
  id: string;
  alunoId: string;
  aluno: string;
  telefone: string | null;
  regra: string;
  evento: EventoDaAutomacao;
  situacao: SituacaoDaEntrega;
  motivo: MotivoDoNaoEnvio | null;
  texto: string;
  criadaEm: string;
  enviadaEm: string | null;
  aguardaEquipe: boolean;
  respostas: RespostaDaConversa[];
}

export interface PaginaDeEntregas {
  itens: EntregaDeAutomacao[];
  total: number;
}

export interface MensagemDoAluno {
  id: string;
  texto: string;
  enviadaEm: string;
  lida: boolean;
  respostas: RespostaDaConversa[];
}

const seg = (valor: string) => encodeURIComponent(valor);

export const listarRegras = () => requisicao<RegraDeAutomacao[]>('/automacoes/regras');
export const criarRegra = (corpo: DadosDaRegra) => requisicao<RegraDeAutomacao>('/automacoes/regras', { metodo: 'POST', corpo });
export const salvarRegra = (id: string, corpo: DadosDaRegra) =>
  requisicao<RegraDeAutomacao>(`/automacoes/regras/${seg(id)}`, { metodo: 'PUT', corpo });
export const ativarRegra = (id: string) => requisicao<RegraDeAutomacao>(`/automacoes/regras/${seg(id)}/ativar`, { metodo: 'POST' });
export const pausarRegra = (id: string) => requisicao<RegraDeAutomacao>(`/automacoes/regras/${seg(id)}/pausar`, { metodo: 'POST' });
export const excluirRegra = (id: string) => requisicao<void>(`/automacoes/regras/${seg(id)}`, { metodo: 'DELETE' });

export const paraRevisar = (pagina: number, sinal?: AbortSignal) => requisicao<PaginaDeEntregas>(`/automacoes/revisar?pagina=${pagina}`, { sinal });
export const historicoDeEntregas = (filtro: FiltroDoHistorico, pagina: number) =>
  requisicao<PaginaDeEntregas>(`/automacoes/historico?filtro=${filtro}&pagina=${pagina}`);
export const proximosDaRegra = (id: string) => requisicao<ProximosDestinatarios>(`/automacoes/regras/${seg(id)}/proximos`);
export const enviarEntrega = (id: string, texto: string) =>
  requisicao<EntregaDeAutomacao>(`/automacoes/entregas/${seg(id)}/enviar`, { metodo: 'POST', corpo: { texto } });
export const resolverEntrega = (id: string, manual: boolean) =>
  requisicao<EntregaDeAutomacao>(`/automacoes/entregas/${seg(id)}/resolver`, { metodo: 'POST', corpo: { manual } });
export const marcarEntregaVista = (id: string) => requisicao<void>(`/automacoes/entregas/${seg(id)}/vista`, { metodo: 'POST' });
/** O `id` nasce no app: reenviar não duplica. */
export const responderEntrega = (id: string, resposta: { id: string; texto: string }) =>
  requisicao<EntregaDeAutomacao>(`/automacoes/entregas/${seg(id)}/respostas`, { metodo: 'POST', corpo: resposta });

export const minhasMensagens = () => requisicao<MensagemDoAluno[]>('/aluno/mensagens');
export const marcarMensagemLida = (id: string) => requisicao<void>(`/aluno/mensagens/${seg(id)}/lida`, { metodo: 'POST' });
export const responderMensagem = (id: string, resposta: { id: string; texto: string }) =>
  requisicao<MensagemDoAluno>(`/aluno/mensagens/${seg(id)}/respostas`, { metodo: 'POST', corpo: resposta });
