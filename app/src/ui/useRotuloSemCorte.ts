import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { escalar } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ESTILOS_TEXTO } from './tipografia';

/**
 * Rótulo de campo nunca corta com "…" (22/12): sem espaço, o "(opcional)" sai primeiro; se ainda não couber, o texto quebra em
 * duas linhas. `aoMedir` vai no `onLayout` da caixa que tem a largura disponível e só a altura do rótulo (13/18, `rotulo` ou `pequeno`).
 */
export function useRotuloSemCorte(rotulo: string): { texto: string; aoMedir: (e: LayoutChangeEvent) => void } {
  const { fatorTexto } = useTema();
  // Larguras divididas pelo tamanho do texto: trocar o tamanho nos Ajustes não invalida a medida.
  const [linha, setLinha] = useState(0);
  // A maior largura em que o rótulo inteiro não coube numa linha.
  const [quebrouEm, setQuebrouEm] = useState(0);
  const semOpcional = linha > 0 && linha <= quebrouEm;
  return {
    texto: semOpcional ? rotulo.replace(/ \(opcional\)$/, '') : rotulo,
    aoMedir: ({ nativeEvent: { layout } }) => {
      const largura = Math.ceil(layout.width) / fatorTexto;
      setLinha(largura);
      if (!semOpcional && layout.height > escalar(ESTILOS_TEXTO.rotulo.lineHeight!, fatorTexto) * 1.5) setQuebrouEm(largura);
    },
  };
}
