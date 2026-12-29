import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AVISO_DE_TELEFONE, pareceTerTelefone } from '../../../dominio/paginaDoProfissional';
import { espaco } from '../../../tema/tokens';
import { Alerta } from '../../../ui/Estados';

/**
 * Campo de texto da página pública com o aviso de telefone embaixo (só avisa, não bloqueia). Envolve sempre: o campo não
 * remonta enquanto se digita, e a região viva já existe quando o aviso entra.
 */
export function ComAvisoDeTelefone({ texto, children }: { texto: string; children: ReactNode }) {
  const avisar = pareceTerTelefone(texto);
  return (
    <View>
      {children}
      <View aria-live="polite" style={avisar ? { marginTop: espaco(0.5) } : null}>
        {avisar ? <Alerta tom="atencao" texto={AVISO_DE_TELEFONE} /> : null}
      </View>
    </View>
  );
}
