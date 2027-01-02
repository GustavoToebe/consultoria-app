import { ArrowLeftRight, EyeOff, MessageCircle } from 'lucide-react-native';
import { createContext, useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

import type { AvaliacaoDaMensagem, ConversaDoAgente, ForcaDoOver, PropostaDoPlano, SaldoDoAgente } from '../../api/tipos';
import { modoDaConversa, NOME_DO_AGENTE, type AlunoDoContexto, type ChaveDoGrupo, type MensagemNaTela, type ModoDaConversa, type PedidoPronto, type SituacaoDoCombinado } from '../../dominio/agente';
import { useAviso } from '../../ui/Aviso';
import { codigoApi } from '../../ui/erros';
import { LARGURA_MENU_LATERAL } from '../../tema/tokens';
import type { AcaoDoMenu } from '../FolhaDeAcoes';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

const web = Platform.OS === 'web';

export const CHAVE_DA_IDENTIDADE = 'agente-identidade';

/** A parte da tela inicial em que a pessoa está: os pedidos de um grupo e, com `pedido`, a busca do aluno dele. */
export interface PassoDoComeco {
  grupo: ChaveDoGrupo;
  pedido?: PedidoPronto;
}

export interface Agente {
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  /** O "Como usar" no lugar da conversa, que continua como estava por trás. */
  guia: boolean;
  /** Abre a conversa já no guia, ou troca para ele com ela aberta; a faixa da primeira vez não volta. */
  abrirGuia: () => void;
  /** Nulo nos grupos e com a conversa começada. */
  passo: PassoDoComeco | null;
  irAoPasso: (passo: PassoDoComeco) => void;
  /** Sai do guia, da busca ou do grupo, nesta ordem; sem nenhum aberto, fecha a conversa (Esc e voltar do celular). */
  voltar: () => void;
  /** O aluno que a pessoa escolheu para um pedido pronto entra no contexto. */
  escolherAluno: (aluno: AlunoDoContexto) => void;
  modo: ModoDaConversa;
  /** O que aconteceu com a conversa fechada e ainda não foi visto ("Resposta nova"). */
  novidade: string | null;
  mensagens: readonly MensagemNaTela[];
  /** O que está escrito no campo e ainda não foi enviado. */
  rascunho: string;
  escrever: (texto: string) => void;
  /** O pedido que está no servidor agora. */
  enviando: string | null;
  /** `outro`: começa a conversa daquele aluno com este pedido. */
  enviar: (texto: string, outro?: AlunoDoContexto) => void;
  /** O servidor não faz nova chamada naquele pedido, cobra só o gasto e responde "Você parou". */
  parar: () => void;
  /** O Parar foi tocado e a chamada que estava no ar ainda não voltou. */
  parando: boolean;
  /** Ajudou / Não ajudou. Verdadeiro = ficou gravado. */
  avaliar: (mensagemId: string, avaliacao: AvaliacaoDaMensagem) => Promise<boolean>;
  /** `incerto`: o pedido saiu e a resposta não chegou; só reler a conversa diz se ele foi atendido. `repetir`: enviar de novo pode dar certo. */
  falha: { incerto: boolean; mensagem: string; pedido: string; repetir?: boolean; para?: AlunoDoContexto } | null;
  relerConversa: () => void;
  relendo: boolean;
  /** A força desta conversa: a escolhida aqui ou, sem escolha, a da consultoria (nula enquanto ela não chega). */
  forca: ForcaDoOver | null;
  escolherForca: (forca: ForcaDoOver) => void;
  contexto: AlunoDoContexto | null;
  /** Com a conversa começada, começa outra: o aluno dela não muda. `tirarApagaConversa`: há mensagens na tela, e ela pergunta antes. */
  tirarContexto: () => void;
  tirarApagaConversa: boolean;
  novaConversa: () => void;
  /** Nula até o primeiro envio. */
  conversaId: string | null;
  /** Põe na tela uma conversa guardada; o próximo pedido continua nela. */
  reabrirConversa: (c: ConversaDoAgente, aluno: AlunoDoContexto | null) => void;
  /** A chave foi desligada no meio do uso: fecha, avisa e some. */
  desligado: () => void;
  saldo: SaldoDoAgente | undefined;
  erroDoSaldo: unknown;
  relerSaldo: () => void;
  desfazendo: string | null;
  /** Volta o rascunho ao que era antes da proposta aplicada. */
  desfazer: (p: PropostaDoPlano) => void;
  /** A proposta como o servidor a deixou: mora na conversa, não no cartão, que some quando ela é minimizada. */
  mudarProposta: (p: PropostaDoPlano) => void;
  /** O que a pessoa fez com o cartão "Guardar isso?" daquela resposta; mora na conversa, como a proposta. */
  resolverCombinado: (mensagemId: string, situacao: SituacaoDoCombinado) => void;
  /** Sobe a cada combinado guardado pela conversa: o "Como eu trabalho" aberto por trás relê. */
  combinadosGuardados: number;
  /** Planos que o assistente mudou e o editor aberto não mostra, porque tem alteração não salva. */
  foraDoEditor: ReadonlySet<string>;
}

export const ContextoDoAgente = createContext<Agente | null>(null);

/** Nulo = o assistente não existe para esta pessoa (chave desligada ou sem a permissão). */
export const useAgente = () => useContext(ContextoDoAgente);

/** Verdadeiro = o erro diz que o assistente foi desligado: quem chama não mostra mais nada, a área some. */
export function useDesligou(): (e: unknown) => boolean {
  const agente = useAgente();
  return (e) => {
    if (codigoApi(e) !== 'AGENTE_INDISPONIVEL') return false;
    agente?.desligado();
    return true;
  };
}
/** 409: outra pessoa (ou outra aba) mudou antes. */
export const ehConflito = (e: unknown): boolean => codigoApi(e) === 'CONFLITO_EDICAO';

/** O balão e o ícone do topo (só um existe por vez): o foco volta aqui quando a conversa fecha. */
export const ID_DO_GATILHO = 'gatilho-do-assistente';
/** Quem tinha o foco (o balão, o ✕, a conversa) saiu da tela: ele vai ao gatilho que estiver lá agora, sem roubar de ninguém. */
export function focarGatilho(): void {
  if (!web) return;
  setTimeout(() => { if (document.activeElement === document.body) document.getElementById(ID_DO_GATILHO)?.focus(); }, 50);
}

export const ID_DO_CAMPO = 'pedido-ao-assistente';
export const ID_DO_CORPO = 'corpo-da-conversa';
export const idDoGrupo = (chave: ChaveDoGrupo) => `grupo-do-over-${chave}`;
/**
 * Web: o foco depois de uma troca de parte, quando quem o tinha já saiu da tela. Sem `id`, o campo do pedido; no celular
 * o corpo da conversa, para o teclado não subir sozinho.
 */
export function focarNaConversa(id = web && window.innerWidth >= LARGURA_MENU_LATERAL ? ID_DO_CAMPO : ID_DO_CORPO): void {
  if (!web) return;
  setTimeout(() => {
    const alvo = document.getElementById(id);
    (alvo?.querySelector<HTMLElement>(':scope > button') ?? alvo)?.focus();
  }, 50);
}

/** Expandir e recolher: `temTamanho` só onde muda alguma coisa (no celular a conversa já ocupa a tela). */
export function useTamanhoDaConversa(): { temTamanho: boolean; expandida: boolean; trocar: () => void } {
  const agente = useAgente()!;
  const { width, height } = useWindowDimensions();
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const expandida = !!preferencias?.expandida;
  return { temTamanho: modoDaConversa({ largura: width, altura: height }, !expandida) !== agente.modo, expandida, trocar: () => mudar({ expandida: !expandida }) };
}

export const FALAR_COM_ELE = `Falar com o ${NOME_DO_AGENTE}`;
/** "Falar com o Over", e o que ele está fazendo: o anel e o ponto não falam com o leitor de tela. */
export function useNomeDoGatilho(): string {
  const agente = useAgente();
  const situacao = agente?.aberto ? null : agente?.enviando ? 'Respondendo' : agente?.novidade;
  return `${FALAR_COM_ELE}${situacao ? `. ${situacao}` : ''}`;
}

/** O que se faz com o balão, no menu "…" da conversa e ao segurar o próprio balão. */
export function useAcoesDoBalao(): { esconder: () => void; menu: AcaoDoMenu[] } {
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const { avisar } = useAviso();
  const esconder = () => {
    mudar({ visivel: false });
    focarGatilho();
    avisar(`O ${NOME_DO_AGENTE} agora fica aqui em cima`, 'neutro', { rotulo: 'Desfazer', aoTocar: () => mudar({ visivel: true }) });
  };
  if (!preferencias) return { esconder, menu: [] };
  const outro = preferencias.lado === 'direita' ? 'esquerda' : 'direita';
  return {
    esconder,
    menu: preferencias.visivel ? [
      { rotulo: 'Esconder balão', detalhe: 'O ícone volta ao topo, ao lado do sino.', Icone: EyeOff, aoTocar: esconder },
      { rotulo: `Passar o balão para a ${outro}`, Icone: ArrowLeftRight, aoTocar: () => mudar({ lado: outro }) },
    ] : [{ rotulo: 'Mostrar balão', detalhe: 'Ele flutua no canto da tela e sai do topo.', Icone: MessageCircle, aoTocar: () => mudar({ visivel: true }) }],
  };
}
