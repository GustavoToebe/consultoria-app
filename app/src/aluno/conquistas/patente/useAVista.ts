import { useEffect, useRef } from 'react';
import { Dimensions, type View } from 'react-native';

/** De quanto em quanto tempo mede: a rolagem do celular não avisa quem está dentro dela. */
const MEDIR_A_CADA_MS = 300;
/** A barra de navegação do celular cobre o pé da janela. */
const PE_COBERTO = 64;

/** Chama `aoVer` quando o bloco do `ref` está inteiro na janela. Só mede com `ativo`, que é raro e curto. */
export function useAVista(ativo: boolean, aoVer: () => void) {
  const no = useRef<View>(null);
  useEffect(() => {
    if (!ativo) return;
    const medir = () => no.current?.measureInWindow((_x, y, _largura, altura) => {
      if (altura > 0 && y >= 0 && y + altura <= Dimensions.get('window').height - PE_COBERTO) aoVer();
    });
    medir();
    const relogio = setInterval(medir, MEDIR_A_CADA_MS);
    return () => clearInterval(relogio);
  }, [ativo, aoVer]);
  return no;
}
