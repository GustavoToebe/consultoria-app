import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';

import type { Cardio } from '../../api/tipos';
import { anuncioDaFase, fasesDoBloco, pausarTimer, pularFase, relogioDoTimer, type TimerDoBloco } from '../../dominio/cardio';
import { vibrar } from '../../ui/vibrar';

/** Relógio de parede lido nos toques e no intervalo (fora da renderização). */
const instante = () => Date.now();

/** Texto para a região viva do leitor de tela. No iOS ela não é lida; no Android e na web, sim (anunciar nos dois repetiria). */
export function useAnuncio() {
  const [anuncio, setAnuncio] = useState('');
  const anunciar = (texto: string) => {
    setAnuncio(texto);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  return { anuncio, anunciar };
}

/**
 * O tique do intervalado: relê o relógio de parede (`relogioDoTimer`) a cada 250 ms e na volta do aplicativo, então a aba em
 * segundo plano não atrasa nada; vibra e anuncia só na troca de fase, nunca a cada segundo; e entrega o fim UMA vez, com o timer
 * parado. Um dono por vez: a tela cheia enquanto está aberta, o bloco do exercício quando ela está fechada, ou o timer da prévia.
 */
export function useRelogioDoIntervalado({ timer, cardio, textoDoFim, aoTerminar }: {
  timer: TimerDoBloco | null;
  cardio: Cardio;
  textoDoFim: string;
  aoTerminar: (parado: TimerDoBloco) => void;
}) {
  const [agora, setAgora] = useState(instante);
  const { anuncio, anunciar } = useAnuncio();
  const faseAnunciada = useRef(-1);
  // O que o intervalo chama na hora de terminar é sempre o da última renderização.
  const fim = useRef(aoTerminar);
  useEffect(() => { fim.current = aoTerminar; });

  const terminar = (t: TimerDoBloco) => {
    faseAnunciada.current = -1;
    vibrar.sucesso();
    anunciar(textoDoFim);
    fim.current(pausarTimer(t, instante()));
  };
  /** A fase em que o timer está, já anunciada por quem mexeu nele (começar, pular). */
  const irPara = (t: TimerDoBloco) => {
    const lido = instante();
    const r = relogioDoTimer(t, fasesDoBloco(cardio), lido);
    faseAnunciada.current = r.indice;
    setAgora(lido);
    if (r.fase) anunciar(anuncioDaFase(r.fase, cardio));
  };

  useEffect(() => {
    if (!timer || timer.pausadoEm != null) return;
    const fases = fasesDoBloco(cardio);
    // O intervalo e a volta do `AppState` podem disparar antes do redesenho que desliga o efeito: termina uma vez só.
    let acabou = false;
    const tique = () => {
      if (acabou) return;
      const t = instante();
      const r = relogioDoTimer(timer, fases, t);
      if (r.terminado) {
        acabou = true;
        return terminar(timer);
      }
      if (r.indice !== faseAnunciada.current) {
        // Voltando do segundo plano depois de várias fases, vibra e anuncia uma vez só, a fase de agora.
        faseAnunciada.current = r.indice;
        vibrar.leve();
        if (r.fase) anunciar(anuncioDaFase(r.fase, cardio));
      }
      setAgora(t);
    };
    const intervalo = setInterval(tique, 250);
    const app = AppState.addEventListener('change', tique);
    return () => {
      clearInterval(intervalo);
      app.remove();
    };
    // `terminar` e `anunciar` só leem refs e setters estáveis; nas dependências recriariam o intervalo a cada redesenho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer, cardio]);

  const pular = (t: TimerDoBloco): TimerDoBloco | null => {
    const novo = pularFase(t, fasesDoBloco(cardio), instante());
    if (relogioDoTimer(novo, fasesDoBloco(cardio), instante()).terminado) {
      terminar(novo);
      return null;
    }
    irPara(novo);
    return novo;
  };

  const relogio = timer ? relogioDoTimer(timer, fasesDoBloco(cardio), timer.pausadoEm ?? agora) : null;
  return {
    /** Nulo sem timer ou com ele já no fim. */
    relogio: relogio && !relogio.terminado && relogio.fase ? { ...relogio, fase: relogio.fase } : null,
    anuncio,
    anunciar,
    /** Pausou ou retomou: relê o instante e diz o que houve. */
    reler: (texto: string) => { setAgora(instante()); anunciar(texto); },
    irPara,
    /** Pula a fase e devolve o timer novo; nulo quando era a última (o fim já foi entregue). */
    pular,
    esquecerFase: () => { faseAnunciada.current = -1; },
  };
}
