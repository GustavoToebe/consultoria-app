import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { contadoresDoMenu, type ContadoresDoMenu } from '../api/contadoresDoMenu';
import { buscarNaRede, preCarregar, useCarregarDaSessao } from '../ui/cacheDaSessao';

/**
 * Os números do menu do treinador (Atualizações "para revisar" e Interessados "inscrições novas") no cache da sessão: só em
 * memória, apagados ao sair ou trocar de conta com todo o cache (`useLimparCacheAoSair`). A chave leva só a conta, como as
 * outras listas: trocar de tela não busca de novo sozinho (antes a chave levava o caminho e cada navegação refazia o `/painel`
 * inteiro e as inscrições).
 */
const chaveDa = (usuarioId: string, meus: boolean, dias: number) => `contadoresDoMenu:${usuarioId}:${meus ? 'meus' : 'todos'}:${dias}`;
/** Piso entre buscas ao trocar de tela e ao voltar ao app ou à aba, como o do `/eu` (`relerAoTrocarDeTela`). */
const VALIDADE = 15_000;
/** A chave do menu montado por quem pode ver algum número: sem ela, as telas que chamam o refresh não perguntam à API (seria 403). */
let chaveMontada: string | null = null;
let buscaMontada: () => Promise<ContadoresDoMenu> = () => contadoresDoMenu();

/** Ao trocar de tela, voltar ao app ou focar a janela: só busca se os números têm mais de 15 s. */
export function revalidarContadoresDoMenu(): void {
  if (chaveMontada) preCarregar(chaveMontada, buscaMontada, VALIDADE);
}

/** Depois de uma ação que muda os números (revisar, tratar inscrição): busca na hora. */
export function atualizarContadoresDoMenu(): void {
  if (chaveMontada) buscarNaRede(chaveMontada, buscaMontada).catch(() => undefined);
}

/**
 * Os contadores para o menu (`undefined` enquanto não vieram ou com `ativo` falso; a falha fica calada, sem travar o menu).
 * `meus` e `dias` são os do "Sem registro" (o padrão do perfil e a preferência do aparelho): entram na chave.
 */
export function useContadoresDoMenu(ativo: boolean, usuarioId: string | undefined, meus = false, dias = 7): ContadoresDoMenu | undefined {
  const chave = ativo && usuarioId ? chaveDa(usuarioId, meus, dias) : null;
  const { dados } = useCarregarDaSessao(chave, () => contadoresDoMenu(meus, dias), { validade: VALIDADE });
  useEffect(() => {
    if (!chave) return;
    chaveMontada = chave;
    buscaMontada = () => contadoresDoMenu(meus, dias);
    const app = AppState.addEventListener('change', (estado) => { if (estado === 'active') revalidarContadoresDoMenu(); });
    // Na web o AppState só vê a aba escondida; voltar de outra janela com a aba à vista é o `focus` (com o mesmo piso).
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('focus', revalidarContadoresDoMenu);
    return () => {
      if (chaveMontada === chave) chaveMontada = null;
      app.remove();
      if (web) window.removeEventListener('focus', revalidarContadoresDoMenu);
    };
  }, [chave, meus, dias]);
  return chave ? dados : undefined;
}
