import { ArrowLeftRight, EyeOff, MessageCircle } from 'lucide-react-native';
import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import { identidadeDoAgente, preferenciasDoAgente } from '../../api/rotas';
import type { AlteracaoDoAgente, ConversaDoAgente, IdentidadeDoAgente, SaldoDoAgente } from '../../api/tipos';
import { comArtigo, IDENTIDADE_PADRAO, type AcaoNaTela, type AlunoDoContexto, type MensagemNaTela, type ModoDaConversa } from '../../dominio/agente';
import { useAviso } from '../../ui/Aviso';
import { buscarNaRede, lerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import type { AcaoDoMenu } from '../FolhaDeAcoes';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

export const CHAVE_DA_IDENTIDADE = 'agente-identidade';
export const CHAVE_DAS_PREFERENCIAS = 'agente-preferencias';

/** Nome e tom, guardados na sessão: salvar nas Configurações muda o balão e a conversa na hora. Sem resposta, o padrão. */
export function useIdentidadeDoAgente(): IdentidadeDoAgente {
  return useCarregarDaSessao(CHAVE_DA_IDENTIDADE, () => identidadeDoAgente(), { validade: 5 * 60_000 }).dados ?? IDENTIDADE_PADRAO;
}

/** A conversa guardou ou desfez uma preferência: a lista das Configurações, se já foi lida, acompanha. */
export function relerPreferencias(): void {
  if (lerDaSessao(CHAVE_DAS_PREFERENCIAS)) buscarNaRede(CHAVE_DAS_PREFERENCIAS, preferenciasDoAgente).catch(() => undefined);
}

export interface Agente {
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  modo: ModoDaConversa;
  /** O que aconteceu com a conversa fechada e ainda não foi visto ("Resposta nova"). */
  novidade: string | null;
  mensagens: readonly MensagemNaTela[];
  /** O que está escrito no campo e ainda não foi enviado. */
  rascunho: string;
  escrever: (texto: string) => void;
  /** O pedido que está no servidor agora. */
  enviando: string | null;
  enviar: (texto: string) => void;
  /** Para de esperar. O servidor não cancela: o pedido pode ser atendido mesmo assim. */
  parar: () => void;
  /** `incerto`: o pedido saiu e a resposta não chegou; só reler a conversa diz se ele foi atendido. `repetir`: enviar de novo pode dar certo. */
  falha: { incerto: boolean; mensagem: string; pedido: string; repetir?: boolean } | null;
  relerConversa: () => void;
  relendo: boolean;
  contexto: AlunoDoContexto | null;
  /** `false` = tirar este aluno do contexto começa uma conversa nova (a tela pergunta antes). */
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
  desfazer: (a: AlteracaoDoAgente) => void;
  esquecerPreferencia: (mensagemId: string, preferenciaId: string) => void;
  /** O que mudou numa ação sensível: mora na conversa, não no cartão, que some quando ela é minimizada. */
  mudarAcao: (id: string, mudanca: Partial<AcaoNaTela>) => void;
  /** Planos que o assistente mudou e o editor aberto não mostra, porque tem alteração não salva. */
  foraDoEditor: ReadonlySet<string>;
  /** A pessoa publicou o plano por um cartão. */
  marcarPublicado: (planoId: string) => void;
  /** Uma ação sensível excluiu o plano: os outros cartões dele se encerram. */
  marcarExcluido: (planoId: string) => void;
}

export const ContextoDoAgente = createContext<Agente | null>(null);

/** Nulo = o assistente não existe para esta pessoa (chave desligada ou sem a permissão). */
export const useAgente = () => useContext(ContextoDoAgente);

/** O balão e o ícone do topo (só um existe por vez): o foco volta aqui quando a conversa fecha. */
export const ID_DO_GATILHO = 'gatilho-do-assistente';
/** Quem tinha o foco (o balão, o ✕, a conversa) saiu da tela: ele vai ao gatilho que estiver lá agora, sem roubar de ninguém. */
export function focarGatilho(): void {
  if (Platform.OS !== 'web') return;
  setTimeout(() => { if (document.activeElement === document.body) document.getElementById(ID_DO_GATILHO)?.focus(); }, 50);
}

/** "Falar com o Over", e o que ele está fazendo: o anel e o ponto não falam com o leitor de tela. */
export function useNomeDoGatilho(): string {
  const agente = useAgente();
  const { nome } = useIdentidadeDoAgente();
  const situacao = agente?.aberto ? null : agente?.enviando ? 'Respondendo' : agente?.novidade;
  return `Falar com ${comArtigo(nome)}${situacao ? `. ${situacao}` : ''}`;
}

/** O que se faz com o balão, no menu "…" da conversa e ao segurar o próprio balão. */
export function useAcoesDoBalao(): { esconder: () => void; menu: AcaoDoMenu[] } {
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const { nome } = useIdentidadeDoAgente();
  const { avisar } = useAviso();
  const quem = comArtigo(nome);
  const esconder = () => {
    mudar({ visivel: false });
    focarGatilho();
    avisar(`${quem[0].toUpperCase()}${quem.slice(1)} agora fica aqui em cima`, 'neutro', { rotulo: 'Desfazer', aoTocar: () => mudar({ visivel: true }) });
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
