import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { adiarNovidades, desmarcarNovidadesVistas, estadoDasNovidades, marcarNovidadesVistas } from '../api/rotas';
import { useSessao } from '../sessao/SessaoProvider';
import { useCarregar } from '../ui/useCarregar';
import { TODAS_AS_NOVIDADES } from './fonte';
import type { Novidade } from './leitura';
import { emLotes, naoVistas, RASCUNHOS_NESTE_BUILD, visiveisPara, type EstadoConhecido } from './regras';

export interface NovidadesDoPainel {
  /** O que esta pessoa pode ver (publicadas e permitidas), do mais novo para o mais antigo. */
  lista: Novidade[];
  /** `null` enquanto o servidor não respondeu (ou falhou): sem selo, sem "Novo" e sem janela; ausente nunca vira zero. */
  estado: EstadoConhecido | null;
  naoVistas: Novidade[];
  /** Otimista: some da contagem na hora e vai ao servidor em lote, com uma pequena espera. */
  marcarVistas: (ids: readonly string[]) => void;
  /** "Marcar como não lida" (o sino): otimista; se o servidor recusar, volta a vista e a promessa falha (quem chamou avisa). */
  desmarcarVistas: (ids: readonly string[]) => Promise<void>;
  /** "Ver amanhã": fecha a janela de hoje, mesmo se a chamada falhar (vale nesta sessão). */
  adiar: () => void;
}

const VAZIO: NovidadesDoPainel = { lista: [], estado: null, naoVistas: [], marcarVistas: () => undefined, desmarcarVistas: async () => undefined, adiar: () => undefined };
const Contexto = createContext<NovidadesDoPainel>(VAZIO);
export const useNovidades = () => useContext(Contexto);
export const ProvedorDeNovidades = ({ valor, children }: { valor: NovidadesDoPainel; children: ReactNode }) =>
  <Contexto.Provider value={valor}>{children}</Contexto.Provider>;

/** Espera para juntar os itens que aparecem quase juntos numa chamada só. */
const ESPERA_DO_LOTE = 800;
/** Nova tentativa depois de falha: no máximo estas, com este intervalo (nada de laço que segure a rede). */
const TENTATIVAS = 3;
const INTERVALO_DA_TENTATIVA = 20_000;

/**
 * Estado das Novidades no painel do treinador (no `_layout`, que mostra o selo no menu; a janela e a página leem o
 * contexto). Falha do servidor não aparece na tela: o estado fica desconhecido e o app tenta de novo umas poucas vezes.
 */
export function useNovidadesDoPainel(): NovidadesDoPainel {
  const { pode, usuario } = useSessao();
  const dono = usuario?.papel === 'TREINADOR' ? usuario.id : null;
  const lista = useMemo(() => visiveisPara(TODAS_AS_NOVIDADES, pode, RASCUNHOS_NESTE_BUILD), [pode]);
  const [tentativa, setTentativa] = useState(0);
  const servidor = useCarregar(dono ? `novidades-estado:${dono}:${tentativa}` : null, () => estadoDasNovidades());
  const { definir } = servidor;
  useEffect(() => {
    if (!servidor.erro || tentativa >= TENTATIVAS - 1) return;
    const relogio = setTimeout(() => setTentativa((t) => t + 1), INTERVALO_DA_TENTATIVA);
    return () => clearTimeout(relogio);
  }, [servidor.erro, tentativa]);

  // O que a tela já marcou (e o adiamento) nesta sessão, do usuário atual: entra no estado antes da resposta.
  const [local, setLocal] = useState<{ dono: string | null; vistas: ReadonlySet<string>; adiado: boolean }>({ dono: null, vistas: new Set(), adiado: false });
  const doDono = local.dono === dono ? local : { dono, vistas: new Set<string>(), adiado: false };
  const remoto = servidor.dados;
  const estado = useMemo<EstadoConhecido | null>(() => remoto
    ? { vistas: new Set([...remoto.vistas, ...doDono.vistas]), adiadoHoje: remoto.adiadoHoje || doDono.adiado }
    : null, [remoto, doDono.vistas, doDono.adiado]);

  const pendentes = useRef(new Set<string>());
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const falhas = useRef(0);
  // A nova tentativa chama a versão atual do envio (o `definir` pode mudar entre uma e outra).
  const enviarDeNovo = useRef<() => Promise<void>>(async () => undefined);
  const enviar = useCallback(async () => {
    relogio.current = null;
    const ids = [...pendentes.current];
    pendentes.current.clear();
    for (const lote of emLotes(ids)) {
      try {
        definir(await marcarNovidadesVistas(lote));
        falhas.current = 0;
      } catch {
        // Fica para a próxima marcação; também tenta de novo sozinho, poucas vezes.
        for (const id of lote) pendentes.current.add(id);
        falhas.current += 1;
      }
    }
    if (pendentes.current.size && falhas.current < TENTATIVAS && relogio.current === null) {
      relogio.current = setTimeout(() => { void enviarDeNovo.current(); }, INTERVALO_DA_TENTATIVA);
    }
  }, [definir]);
  useEffect(() => { enviarDeNovo.current = enviar; }, [enviar]);
  useEffect(() => () => { if (relogio.current) clearTimeout(relogio.current); }, []);

  const marcarVistas = useCallback((ids: readonly string[]) => {
    if (!dono) return;
    const novos = ids.filter((id) => !estado?.vistas.has(id) && !doDono.vistas.has(id));
    if (!novos.length) return;
    setLocal((atual) => {
      const base = atual.dono === dono ? atual : { dono, vistas: new Set<string>(), adiado: false };
      return { ...base, vistas: new Set([...base.vistas, ...novos]) };
    });
    for (const id of novos) pendentes.current.add(id);
    falhas.current = 0;
    if (relogio.current === null) relogio.current = setTimeout(() => { void enviar(); }, ESPERA_DO_LOTE);
  }, [dono, estado, doDono.vistas, enviar]);

  const desmarcarVistas = useCallback(async (ids: readonly string[]) => {
    if (!dono || !remoto) return;
    const fora = new Set(ids);
    for (const id of ids) pendentes.current.delete(id);
    setLocal((atual) => (atual.dono === dono ? { ...atual, vistas: new Set([...atual.vistas].filter((id) => !fora.has(id))) } : atual));
    definir({ ...remoto, vistas: remoto.vistas.filter((id) => !fora.has(id)) });
    try {
      definir(await desmarcarNovidadesVistas([...ids]));
    } catch (e) {
      setLocal((atual) => ({ ...(atual.dono === dono ? atual : { dono, adiado: false }), vistas: new Set([...(atual.dono === dono ? atual.vistas : []), ...ids]) }));
      throw e;
    }
  }, [dono, remoto, definir]);

  const adiar = useCallback(() => {
    if (!dono) return;
    setLocal((atual) => ({ ...(atual.dono === dono ? atual : { dono, vistas: new Set<string>() }), adiado: true }));
    adiarNovidades().then(definir, () => undefined);
  }, [dono, definir]);

  return { lista, estado, naoVistas: naoVistas(lista, estado), marcarVistas, desmarcarVistas, adiar };
}
