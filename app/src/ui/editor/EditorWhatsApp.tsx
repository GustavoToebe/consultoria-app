// STUB TEMPORÁRIO (feat/app-layouts) — descartar no merge em favor de feat/app-ui-editors-pdf.
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../Campo';
import { Texto } from '../Texto';

export interface EditorInserivelHandle {
  inserirNoCursor: (texto: string) => void;
}

export interface EditorWhatsAppProps {
  valor: string;
  aoMudar: (texto: string) => void;
  rotulo?: string;
  erro?: string | null;
  desabilitado?: boolean;
  maxLength?: number;
  placeholder?: string;
}

export const EditorWhatsApp = forwardRef<EditorInserivelHandle, EditorWhatsAppProps>(function EditorWhatsApp(
  { valor, aoMudar, rotulo = 'Mensagem', erro, desabilitado, maxLength = 4096, placeholder },
  ref,
) {
  useImperativeHandle(ref, () => ({
    inserirNoCursor: (texto: string) => aoMudar(valor ? `${valor}${texto}` : texto),
  }), [valor, aoMudar]);

  return (
    <View style={estilos.caixa}>
      <Campo
        rotulo={rotulo}
        valor={valor}
        aoMudar={aoMudar}
        erro={erro}
        linhas={8}
        maxLength={maxLength}
        editable={!desabilitado}
        placeholder={placeholder}
      />
      <Texto variante="pequeno" numerico>{`${valor.length} / ${maxLength.toLocaleString('pt-BR')}`}</Texto>
    </View>
  );
});

export function PreviaBalaoWhatsApp({ textoRenderizado, titulo = 'Prévia no WhatsApp' }: { textoRenderizado: string; titulo?: string }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.previa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto variante="pequeno">{titulo}</Texto>
      <View style={[estilos.balao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        <Texto>{textoRenderizado || 'A prévia aparecerá aqui.'}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { gap: espaco(0.75) },
  previa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  balao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
});
