import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { marcarPendencia } from '../plataforma/pendenciasDaJanela';
import { AvisoSairSemSalvar, type TextosDaSaida } from '../ui/GuardaDeSaida';

/**
 * Fechar uma Folha de criar ou editar (X, Cancelar, Esc, toque fora): com alteração, pergunta "Sair sem salvar?" antes;
 * sem, fecha na hora. "Sair sem salvar" chama `descartar` (que zera o rascunho e fecha); "Continuar editando" deixa tudo
 * como estava. `aviso` pode ir dentro ou fora da Folha (o `PainelConfirmacao` acha a do topo). `textos` troca os da pergunta.
 *
 * Só na web: o painel devolve o foco a quem o tinha ao abrir, que pelo X ou pelo Cancelar é o botão: o último campo de
 * texto da folha recebe o foco antes de o aviso abrir, e "Continuar editando" volta para ele. O Esc que fecha o aviso não
 * fecha a Folha junto (a `ui/Folha` ignora o Esc que outra camada já tratou).
 */
export function useFecharComAviso(visivel: boolean, alterado: boolean, descartar: () => void, textos?: Partial<TextosDaSaida>) {
  const [perguntando, setPerguntando] = useState(false);
  const ultimoCampo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !visivel) return;
    const guardar = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) ultimoCampo.current = e.target;
    };
    document.addEventListener('focusin', guardar);
    return () => {
      document.removeEventListener('focusin', guardar);
      ultimoCampo.current = null;
    };
  }, [visivel]);

  useEffect(() => (visivel && alterado ? marcarPendencia() : undefined), [visivel, alterado]);

  const fechar = () => {
    if (!alterado) { descartar(); return; }
    if (ultimoCampo.current?.isConnected) ultimoCampo.current.focus({ preventScroll: true });
    setPerguntando(true);
  };

  const aviso = (
    <AvisoSairSemSalvar visivel={perguntando} textos={textos} aoContinuar={() => setPerguntando(false)}
      aoSair={() => { setPerguntando(false); descartar(); }} />
  );
  return { fechar, aviso };
}
