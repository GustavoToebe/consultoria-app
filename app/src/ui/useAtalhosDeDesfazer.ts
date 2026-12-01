import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { acaoDoAtalho } from '../dominio/atalhosDeDesfazer';

const emCampoDeTexto = (alvo: EventTarget | null) => {
  const el = alvo as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
};

/** Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y na tela do editor (só na web; no celular fica o botão). */
export function useAtalhosDeDesfazer(aoDesfazer: () => void, aoRefazer: () => void) {
  const atual = useRef({ aoDesfazer, aoRefazer });
  useEffect(() => {
    atual.current = { aoDesfazer, aoRefazer };
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const aoTeclar = (e: KeyboardEvent) => {
      const acao = acaoDoAtalho({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, emCampo: emCampoDeTexto(e.target) });
      if (!acao) return;
      e.preventDefault();
      if (acao === 'desfazer') atual.current.aoDesfazer();
      else atual.current.aoRefazer();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);
}
