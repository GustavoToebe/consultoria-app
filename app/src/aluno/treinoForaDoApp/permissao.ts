import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { carregarNotificacoes } from '../compromissos/lembretes';
import { prepararCanalDoTreino } from './notificacoes';

/** A permissão do aparelho para notificar (Android 13+ pergunta uma vez; depois só nas configurações). `indisponivel`: sem módulo (Expo Go no Android) ou web. */
export type EstadoDaPermissao = 'concedida' | 'negada' | 'pergunta' | 'indisponivel';

// `canAskAgain` sem permissão = o aparelho ainda mostra o diálogo (nunca perguntado, ou negado uma vez no Android 13+).
function estadoDe(p: { granted: boolean; status: string; canAskAgain: boolean }): EstadoDaPermissao {
  if (p.granted) return 'concedida';
  return p.status === 'undetermined' || p.canAskAgain ? 'pergunta' : 'negada';
}

export async function lerPermissaoDeNotificacao(): Promise<EstadoDaPermissao> {
  const Notifications = await carregarNotificacoes();
  return Notifications ? estadoDe(await Notifications.getPermissionsAsync()) : 'indisponivel';
}

/**
 * O aparelho nunca mostrou o pedido (`undetermined`: o Android guarda que já perguntou). Só aí o app pede sozinho (D9); depois de
 * uma recusa, mesmo com `canAskAgain`, só o botão das preferências pede.
 */
export async function permissaoNuncaPedida(): Promise<boolean> {
  const Notifications = await carregarNotificacoes();
  return !!Notifications && (await Notifications.getPermissionsAsync()).status === 'undetermined';
}

/** Pede a permissão (o canal do treino é criado antes: no Android 13 o pedido só aparece com canal existente). */
export async function pedirPermissaoDeNotificacao(): Promise<EstadoDaPermissao> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications) return 'indisponivel';
  await prepararCanalDoTreino(Notifications);
  return estadoDe(await Notifications.requestPermissionsAsync());
}

export const abrirConfiguracoesDoAndroid = (): Promise<void> => Linking.openSettings();

/**
 * Estado da permissão para a tela: lê ao montar e quando o app volta ao primeiro plano (a pessoa pode ter mudado nas
 * configurações). `estado` é `null` até a primeira leitura.
 */
export function useEstadoDaPermissao() {
  const [estado, setEstado] = useState<EstadoDaPermissao | null>(null);
  const montado = useRef(true);
  const leitura = useRef(0);
  // Só a resposta da chamada mais recente vale (uma leitura lenta não sobrescreve um pedido que terminou depois).
  const aplicar = useCallback(async (buscar: () => Promise<EstadoDaPermissao>) => {
    const numero = ++leitura.current;
    const novo = await buscar();
    if (montado.current && numero === leitura.current) setEstado(novo);
    return novo;
  }, []);
  const atualizar = useCallback(() => aplicar(lerPermissaoDeNotificacao), [aplicar]);
  const pedir = useCallback(() => aplicar(pedirPermissaoDeNotificacao), [aplicar]);
  const abrirConfiguracoes = useCallback(() => { abrirConfiguracoesDoAndroid().catch(() => undefined); }, []);

  useEffect(() => {
    montado.current = true;
    atualizar().catch(() => undefined);
    const inscricao = AppState.addEventListener('change', (e) => { if (e === 'active') atualizar().catch(() => undefined); });
    return () => { montado.current = false; inscricao.remove(); };
  }, [atualizar]);

  return { estado, atualizar, pedir, abrirConfiguracoes };
}
