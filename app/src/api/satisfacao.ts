import { requisicao } from './cliente';

/**
 * Pesquisa de satisfação (NPS), `docs/planos/pesquisa-de-satisfacao-nps.md` (V190). Chave POR CONSULTORIA, desligada por padrão
 * (`ligada` da configuração, só o Administrador liga): desligada, o aluno não vê convite e o treinador só vê o histórico.
 * Permissões: `SATISFACAO_LER` (painel, respostas, configuração) e `SATISFACAO_ALTERAR` (configurar e pedir; depende da primeira).
 * `motivo` e `relatoProblema` são texto livre do aluno: nunca em log, aviso ou cache.
 */

export type CodigoDaArea = 'MONTAGEM_TREINOS' | 'DIETA' | 'ATENDIMENTO' | 'PRAZO_ATUALIZACOES' | 'APLICATIVO';

export interface AreaDaConfiguracao {
  codigo: CodigoDaArea;
  /** Só na resposta (na entrada o servidor ignora). */
  nome?: string;
  ativa: boolean;
}

/** `GET`/`PUT /satisfacao/configuracao`. `versao` nula = a consultoria nunca salvou (o GET traz o padrão: desligada, 5 áreas ligadas). */
export interface ConfiguracaoDaSatisfacao {
  ligada: boolean;
  areas: AreaDaConfiguracao[];
  versao: number | null;
}

export interface PedirAvaliacaoResposta {
  convidados: number;
  /** Alunos que já tinham convite nos últimos 30 dias (trava anti-spam). */
  ignorados: number;
}

/**
 * `GET /satisfacao/pedir/previa` (14/12): quantos receberiam o convite se o pedido saísse agora, só contagens (409
 * `SATISFACAO_DESLIGADA` com a pesquisa desligada). Leitura pura: não convida ninguém.
 */
export interface PreviaDoPedido {
  receberao: number;
  /** Já convidados nos últimos 30 dias (a mesma trava anti-spam do pedido). */
  foraPorConviteRecente: number;
  /** Alunos ativos que ficam de fora por não ter o app (o pedido só vai a quem tem conta e acesso ativo). */
  foraSemApp: number;
}

export interface AreaDaPergunta {
  codigo: CodigoDaArea;
  nome: string;
}

/** `GET /aluno/satisfacao/pendente`: `disponivel` falso = sem cartão. Leitura pura, nunca grava. */
export interface PesquisaPendente {
  disponivel: boolean;
  conviteId: string | null;
  expiraEm: string | null;
  areas: AreaDaPergunta[];
}

/** `nota` nula = "Não se aplica". */
export interface NotaDaAreaEnviada {
  codigo: CodigoDaArea;
  nota: number | null;
}

/** `POST /aluno/satisfacao/responder`: 201 na primeira vez, 200 no reenvio, 404 `SEM_CONVITE`, 422 `SATISFACAO_INVALIDA`. */
export interface RespostaDaPesquisa {
  notaGeral: number;
  motivo: string | null;
  autorizaContato: boolean;
  teveProblema: boolean;
  relatoProblema: string | null;
  areas: NotaDaAreaEnviada[];
}

export interface MediaDaArea {
  codigo: CodigoDaArea;
  nome: string;
  /** Nula = só "Não se aplica" no período. */
  media: number | null;
  avaliacoes: number;
  naoSeAplica: number;
}

/** `nps`, `taxaDeResposta` nulos = sem base ("—", nunca 0). `poucasRespostas` = menos de 5 respostas no período. */
export interface PainelDaSatisfacao {
  totalRespostas: number;
  nps: number | null;
  promotores: number;
  neutros: number;
  detratores: number;
  convidados: number;
  respondidos: number;
  taxaDeResposta: number | null;
  comAtencao: number;
  poucasRespostas: boolean;
  areas: MediaDaArea[];
}

export interface NotaPorArea {
  codigo: CodigoDaArea;
  nome: string;
  naoSeAplica: boolean;
  nota: number | null;
}

export interface RespostaDaLista {
  id: string;
  alunoId: string;
  alunoNome: string | null;
  alunoAtivo: boolean;
  alunoAnonimizado: boolean;
  /** Só vem com `autorizaContato` e aluno ativo, não anonimizado, com telefone. */
  telefoneContato: string | null;
  notaGeral: number;
  motivo: string | null;
  autorizaContato: boolean;
  teveProblema: boolean;
  relatoProblema: string | null;
  /** A regra "Avaliação baixa" valia no envio (nota 0 a 6 ou teve problema). */
  atencao: boolean;
  criadoEm: string;
  areas: NotaPorArea[];
}

export interface PaginaDeRespostas {
  itens: RespostaDaLista[];
  total: number;
}

export type FiltroDasRespostas = 'TODAS' | 'ATENCAO' | 'CONTATO' | 'PROBLEMA';

/** Datas `YYYY-MM-DD` de Brasília; as duas ausentes = todo o período (uma só é 400 `PERIODO_INVALIDO`). */
export interface PeriodoDaSatisfacao {
  de?: string;
  ate?: string;
}

const consulta = (p: PeriodoDaSatisfacao, extra: Record<string, string | number> = {}) => {
  const q = new URLSearchParams();
  if (p.de) q.set('de', p.de);
  if (p.ate) q.set('ate', p.ate);
  Object.entries(extra).forEach(([k, v]) => q.set(k, String(v)));
  const s = q.toString();
  return s ? `?${s}` : '';
};

// ---- equipe ----
export const configuracaoDaSatisfacao = () => requisicao<ConfiguracaoDaSatisfacao>('/satisfacao/configuracao');
export const salvarSatisfacao = (corpo: ConfiguracaoDaSatisfacao) =>
  requisicao<ConfiguracaoDaSatisfacao>('/satisfacao/configuracao', { metodo: 'PUT', corpo });
export const pedirAvaliacao = () => requisicao<PedirAvaliacaoResposta>('/satisfacao/pedir', { metodo: 'POST' });
export const previaDoPedido = () => requisicao<PreviaDoPedido>('/satisfacao/pedir/previa');
/** Chave do `useCarregar` da prévia do pedido; a tela soma a abertura do diálogo, para contar de novo a cada vez. */
export const CHAVE_DA_PREVIA_DO_PEDIDO = 'satisfacao-pedir-previa';
export const painelDaSatisfacao = (periodo: PeriodoDaSatisfacao) =>
  requisicao<PainelDaSatisfacao>(`/satisfacao/painel${consulta(periodo)}`);
export const respostasDaSatisfacao = (periodo: PeriodoDaSatisfacao, filtro: FiltroDasRespostas, pagina = 0, tamanho = 20) =>
  requisicao<PaginaDeRespostas>(`/satisfacao/respostas${consulta(periodo, { filtro, pagina, tamanho })}`);

// ---- aluno ----
export const pesquisaPendente = () => requisicao<PesquisaPendente>('/aluno/satisfacao/pendente');
/** "Agora não": esconde o cartão por 3 dias (204). */
export const adiarPesquisa = () => requisicao<void>('/aluno/satisfacao/adiar', { metodo: 'POST' });
export const responderPesquisa = (corpo: RespostaDaPesquisa) =>
  requisicao<void>('/aluno/satisfacao/responder', { metodo: 'POST', corpo });
