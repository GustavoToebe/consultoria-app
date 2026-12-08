import { forwardRef, useImperativeHandle } from 'react';
import { View } from 'react-native';

import { Campo } from '../Campo';
import { Texto } from '../Texto';
import { TextoFormatado } from '../TextoFormatado';

/**
 * STUB TEMPORÁRIO da branch `feat/app-contratos`:
 * Substituído pela implementação real da branch `feat/app-ui-editors-pdf` no merge.
 */
export interface EditorInserivelHandle {
  inserirNoCursor: (texto: string) => void;
}

export interface EditorDocumentoRicoProps {
  valor: string;
  aoMudar: (valor: string) => void;
  rotulo?: string;
  placeholder?: string;
  erro?: string;
  ajuda?: string;
  maxLength?: number;
  desabilitado?: boolean;
  permitirLinks?: boolean;
}

export const EditorDocumentoRico = forwardRef<EditorInserivelHandle, EditorDocumentoRicoProps>(function EditorDocumentoRico(
  { valor, aoMudar, rotulo = 'Conteúdo', erro, ajuda, maxLength },
  ref,
) {
  useImperativeHandle(ref, () => ({
    inserirNoCursor: (texto: string) => aoMudar(valor + texto),
  }), [valor, aoMudar]);

  return (
    <Campo rotulo={rotulo} valor={valor} aoMudar={aoMudar} linhas={16} erro={erro} ajuda={ajuda} maxLength={maxLength} />
  );
});

export interface PreviaFolhaDocumentoProps {
  conteudo: string | null | undefined;
  titulo?: string;
  consultoriaNome?: string;
  assuntoEmail?: string;
  selecionavel?: boolean;
}

export function PreviaFolhaDocumento({ conteudo, titulo, consultoriaNome, assuntoEmail, selecionavel }: PreviaFolhaDocumentoProps) {
  return (
    <View>
      {consultoriaNome ? <Texto variante="pequeno">{consultoriaNome}</Texto> : null}
      {titulo ? <Texto variante="bloco">{titulo}</Texto> : null}
      {assuntoEmail ? <Texto variante="suave">{assuntoEmail}</Texto> : null}
      <TextoFormatado texto={conteudo ?? ''} selecionavel={selecionavel} />
    </View>
  );
}
