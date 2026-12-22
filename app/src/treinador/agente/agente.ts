import { createContext, useContext } from 'react';

import { identidadeDoAgente, preferenciasDoAgente } from '../../api/rotas';
import type { AlteracaoDoAgente, IdentidadeDoAgente, SaldoDoAgente } from '../../api/tipos';
import { IDENTIDADE_PADRAO, type AlunoDoContexto, type MensagemNaTela } from '../../dominio/agente';
import { buscarNaRede, lerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';

export const CHAVE_DA_IDENTIDADE = 'agente-identidade';
export const CHAVE_DAS_PREFERENCIAS = 'agente-preferencias';

/** Nome, forma e tom, guardados na sessão: salvar nas Configurações muda o botão e o painel na hora. Sem resposta, o padrão. */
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
  mensagens: readonly MensagemNaTela[];
  /** O que está escrito no campo e ainda não foi enviado. */
  rascunho: string;
  escrever: (texto: string) => void;
  /** O pedido que está no servidor agora. */
  enviando: string | null;
  enviar: (texto: string) => void;
  /** `incerto`: a rede caiu depois de o pedido sair; só reler a conversa diz se ele foi atendido. */
  falha: { incerto: boolean; mensagem: string } | null;
  relerConversa: () => void;
  relendo: boolean;
  contexto: AlunoDoContexto | null;
  /** `false` = tirar este aluno do contexto começa uma conversa nova (a tela pergunta antes). */
  tirarContexto: () => void;
  tirarApagaConversa: boolean;
  novaConversa: () => void;
  saldo: SaldoDoAgente | undefined;
  erroDoSaldo: unknown;
  relerSaldo: () => void;
  desfazendo: string | null;
  desfazer: (a: AlteracaoDoAgente) => void;
  esquecerPreferencia: (mensagemId: string, preferenciaId: string) => void;
  /** Planos que o assistente mudou e o editor aberto não mostra, porque tem alteração não salva. */
  foraDoEditor: ReadonlySet<string>;
  /** Alterações que já foram publicadas por aqui. */
  publicadas: ReadonlySet<string>;
  marcarPublicado: (planoId: string) => void;
}

export const ContextoDoAgente = createContext<Agente | null>(null);

/** Nulo = o assistente não existe para esta pessoa (chave desligada ou sem a permissão). */
export const useAgente = () => useContext(ContextoDoAgente);
