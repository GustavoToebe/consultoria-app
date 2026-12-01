import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Abaixo disto a diferença é a barra do navegador que some e volta, não o teclado. */
const MINIMO_DO_TECLADO = 80;

/**
 * Quanto do pé da janela o teclado virtual cobre na web do celular (px), pela `visualViewport`: no Chrome e no Safari o
 * teclado só encolhe a área visível, e o que é `position: fixed` (a camada da `Folha`) continua com a altura toda, com o
 * rodapé atrás do teclado. Só conta com um campo de texto focado e sem zoom de pinça (o zoom também encolhe a área visível e
 * a folha pularia); diferença pequena (barra do navegador) é zero.
 */
export function folgaDoTeclado(m: { alturaDaJanela: number; alturaVisivel: number; topoVisivel: number; escala: number; campoFocado: boolean }): number {
  if (!m.campoFocado || Math.abs(m.escala - 1) > 0.01) return 0;
  const folga = Math.round(m.alturaDaJanela - m.alturaVisivel - m.topoVisivel);
  return folga >= MINIMO_DO_TECLADO ? folga : 0;
}

const ehCampo = (el: Element | null) => !!el?.matches?.('input, textarea, [contenteditable="true"]');

/**
 * Folga do teclado virtual na web (`folgaDoTeclado`), acompanhando a `visualViewport` e o foco; zero no nativo (lá é o
 * `KeyboardAvoidingView`), sem `visualViewport` ou com o teclado fechado. Ao sair de um campo mede um quadro depois: o foco
 * que pula para o campo seguinte não faz a folha descer e subir.
 */
export function useTecladoDaWeb(): number {
  const [folga, setFolga] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    let quadro = 0;
    const medir = () => setFolga(folgaDoTeclado({
      alturaDaJanela: window.innerHeight, alturaVisivel: vv.height, topoVisivel: vv.offsetTop, escala: vv.scale, campoFocado: ehCampo(document.activeElement),
    }));
    const depois = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medir);
    };
    medir();
    vv.addEventListener('resize', medir);
    vv.addEventListener('scroll', medir);
    document.addEventListener('focusin', medir);
    document.addEventListener('focusout', depois);
    return () => {
      cancelAnimationFrame(quadro);
      vv.removeEventListener('resize', medir);
      vv.removeEventListener('scroll', medir);
      document.removeEventListener('focusin', medir);
      document.removeEventListener('focusout', depois);
    };
  }, []);
  return folga;
}
