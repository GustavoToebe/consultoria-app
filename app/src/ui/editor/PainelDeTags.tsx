import { View } from 'react-native';

import type { TagLayout } from '../../dominio/tagsDeLayout';
import { Botao } from '../Botao';
import { Texto } from '../Texto';

/**
 * STUB TEMPORÁRIO da branch `feat/app-contratos`:
 * Substituído pela implementação real da branch `feat/app-ui-editors-pdf` no merge.
 */
export interface PainelDeTagsProps {
  tags: readonly TagLayout[];
  aoEscolher: (codigo: string) => void;
  titulo?: string;
  dica?: string;
  desabilitado?: boolean;
}

export function PainelDeTags({ tags, aoEscolher, titulo, dica, desabilitado }: PainelDeTagsProps) {
  return (
    <View>
      {titulo ? <Texto variante="bloco" nivel={3}>{titulo}</Texto> : null}
      {dica ? <Texto variante="pequeno">{dica}</Texto> : null}
      {tags.map((t) => (
        <Botao key={t.codigo} rotulo={t.codigo} tipo="secundario" tamanho="pequeno" desabilitado={desabilitado} aoTocar={() => aoEscolher(t.codigo)} />
      ))}
    </View>
  );
}
