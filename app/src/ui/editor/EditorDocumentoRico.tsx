// STUB TEMPORÁRIO (feat/app-layouts) — descartar no merge em favor de feat/app-ui-editors-pdf.
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../Campo';
import { Texto } from '../Texto';
import type { EditorInserivelHandle } from './EditorWhatsApp';

export interface EditorDocumentoRicoProps {
  valor: string;
  aoMudar: (texto: string) => void;
  rotulo?: string;
  erro?: string | null;
  desabilitado?: boolean;
  permitirLinks?: boolean;
  maxLength?: number;
  placeholder?: string;
}

export const EditorDocumentoRico = forwardRef<EditorInserivelHandle, EditorDocumentoRicoProps>(function EditorDocumentoRico(
  { valor, aoMudar, rotulo = 'Conteúdo', erro, desabilitado, maxLength = 50000, placeholder },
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
        linhas={10}
        maxLength={maxLength}
        editable={!desabilitado}
        placeholder={placeholder}
      />
      <Texto variante="pequeno" numerico>{`${valor.length} / ${maxLength.toLocaleString('pt-BR')}`}</Texto>
    </View>
  );
});

export function PreviaFolhaDocumento({
  conteudo,
  titulo = 'Prévia do documento',
  consultoriaNome,
  assuntoEmail,
  selecionavel,
}: {
  conteudo: string;
  titulo?: string;
  consultoriaNome?: string | null;
  assuntoEmail?: string | null;
  selecionavel?: boolean;
}) {
  const { cores } = useTema();
  return (
    <View style={[estilos.previa, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="pequeno">{titulo}</Texto>
      {consultoriaNome ? <Texto variante="bloco">{consultoriaNome}</Texto> : null}
      {assuntoEmail ? <Texto variante="suave">{`Assunto: ${assuntoEmail}`}</Texto> : null}
      <Texto selectable={selecionavel}>{conteudo.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || 'A prévia aparecerá aqui.'}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { gap: espaco(0.75) },
  previa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(2), gap: espaco(1) },
});
