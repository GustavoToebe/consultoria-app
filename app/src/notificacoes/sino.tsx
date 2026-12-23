import { usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { contagemDeNotificacoes } from '../api/rotas';
import { useSessao } from '../sessao/SessaoProvider';
import { useCarregar } from '../ui/useCarregar';

/**
 * O sino (central de notificações): o número (avisos e comunicados não lidos, a aba "Para você"), o ponto das novidades não
 * vistas do treinador e o painel. Um dono só, no layout de cada área: o botão do menu, o do Início e a página do histórico leem daqui.
 */
export interface Sino {
  /** O número do sino; 0 com a contagem desconhecida (falha ou sem internet): ausente nunca vira número. */
  total: number;
  /** Há novidade do app não vista: sem número, o sino mostra só um ponto. */
  temNovidade: boolean;
  /** Sem internet o painel diz isso e não marca nada (marcar é só online). */
  online: boolean;
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  /** Muda o número na hora, antes da resposta: tira ao marcar (uma ou todas); negativo devolve ("Marcar como não lida"). */
  descontar: (quantas: number | 'todas') => void;
  /** Pergunta o número de novo, sem o piso (depois de marcar). */
  recontar: () => void;
}

const FORA: Sino = { total: 0, temNovidade: false, online: false, aberto: false, abrir: () => undefined, fechar: () => undefined, descontar: () => undefined, recontar: () => undefined };
/** Fora do provedor (o público, a trava do contrato): sem número e sem painel. */
export const ContextoDoSino = createContext<Sino>(FORA);
export const useSino = () => useContext(ContextoDoSino);

/** No máximo uma contagem por minuto ao trocar de tela, voltar ao app ou focar a janela (decisão 9 do plano). */
const PISO = 60_000;

/**
 * O estado do sino (chame no layout e passe ao `ProvedorDoSino`). `temNovidade` só do treinador (o aluno passa falso).
 * A falha da contagem fica calada: o sino segue sem número, sem alerta, e tenta de novo na próxima troca de tela.
 */
export function useSinoDoPainel(temNovidade: boolean, online: boolean): Sino {
  const { usuario } = useSessao();
  const dono = usuario?.papel === 'TREINADOR' || usuario?.papel === 'ALUNO' ? usuario.id : null;
  const caminho = usePathname();
  const [rodada, setRodada] = useState(0);
  const ultima = useRef(0);
  // Funções estáveis (só refs e o setter): os efeitos abaixo não se refazem a cada desenho.
  const [recontar] = useState(() => () => { ultima.current = Date.now(); setRodada((r) => r + 1); });
  const [revalidar] = useState(() => () => { if (Date.now() - ultima.current >= PISO) recontar(); });
  const chave = dono && online ? `sino:${dono}:${rodada}` : null;
  // A resposta leva a chave em que foi pedida: o desconto otimista vale sobre a contagem em que foi feito.
  const carga = useCarregar(chave, (c) => contagemDeNotificacoes().then((r) => ({ chave: c, naoLidas: r.naoLidas })));
  const [desconto, setDesconto] = useState<{ chave: string | null; quantas: number | 'todas' }>({ chave: null, quantas: 0 });
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    // A primeira contagem já sai pela chave inicial; daqui em diante, cada troca de tela revalida com o piso.
    if (ultima.current === 0) { ultima.current = Date.now(); return; }
    revalidar();
  }, [caminho, revalidar]);
  useEffect(() => {
    const app = AppState.addEventListener('change', (estado) => { if (estado === 'active') revalidar(); });
    // Na web o AppState só vê a aba escondida; voltar de outra janela com a aba à vista é o `focus`.
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('focus', revalidar);
    return () => {
      app.remove();
      if (web) window.removeEventListener('focus', revalidar);
    };
  }, [revalidar]);

  const dados = carga.erro ? undefined : carga.dados;
  const descontadas = dados && desconto.chave === dados.chave ? (desconto.quantas === 'todas' ? dados.naoLidas : desconto.quantas) : 0;
  const daApi = dados ? Math.max(0, dados.naoLidas - descontadas) : 0;
  return {
    total: dono ? daApi : 0,
    temNovidade: !!dono && temNovidade,
    online,
    aberto: aberto && !!dono,
    abrir: () => setAberto(true),
    fechar: () => setAberto(false),
    descontar: (quantas) => setDesconto((d) => {
      const base = dados?.chave ?? null;
      if (d.chave !== base) return { chave: base, quantas };
      return { chave: base, quantas: d.quantas === 'todas' || quantas === 'todas' ? 'todas' : d.quantas + quantas };
    }),
    recontar,
  };
}
