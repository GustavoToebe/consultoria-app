import { useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

/**
 * Soltar arquivos do computador sobre uma área (só na web; no celular não faz nada e os botões continuam valendo, WCAG 2.5.7).
 * Devolve se há arquivo por cima agora, para a área se destacar. `travada`: soltar não faz nada. O react-native-web não repassa os
 * eventos de arrastar: vão direto no elemento, com limpeza. O contador evita o pisca do `dragleave` ao passar sobre os filhos.
 */
export function useSoltarArquivos(area: RefObject<View | null>, aoSoltar: (arquivos: File[]) => void, travada: boolean): boolean {
  const [sobreAArea, setSobreAArea] = useState(false);
  const soltarRef = useRef(aoSoltar);
  const travadaRef = useRef(travada);
  useEffect(() => { soltarRef.current = aoSoltar; travadaRef.current = travada; });

  useEffect(() => {
    const no = area.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !no?.addEventListener) return undefined;
    let dentro = 0;
    const temArquivo = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const entrou = (e: DragEvent) => { if (!temArquivo(e)) return; e.preventDefault(); dentro += 1; setSobreAArea(true); };
    const passando = (e: DragEvent) => { if (!temArquivo(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = travadaRef.current ? 'none' : 'copy'; };
    const saiu = () => { dentro = Math.max(0, dentro - 1); if (dentro === 0) setSobreAArea(false); };
    const soltou = (e: DragEvent) => {
      e.preventDefault();
      dentro = 0;
      setSobreAArea(false);
      const arquivos = Array.from(e.dataTransfer?.files ?? []);
      if (arquivos.length && !travadaRef.current) soltarRef.current(arquivos);
    };
    no.addEventListener('dragenter', entrou);
    no.addEventListener('dragover', passando);
    no.addEventListener('dragleave', saiu);
    no.addEventListener('drop', soltou);
    return () => {
      no.removeEventListener('dragenter', entrou);
      no.removeEventListener('dragover', passando);
      no.removeEventListener('dragleave', saiu);
      no.removeEventListener('drop', soltou);
    };
  }, [area]);

  return sobreAArea && !travada;
}
