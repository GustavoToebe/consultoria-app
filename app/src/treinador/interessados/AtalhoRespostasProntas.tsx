import { router } from 'expo-router';
import { MessageSquareText } from 'lucide-react-native';
import type { ReactElement } from 'react';

import { Botao } from '../../ui/Botao';

/**
 * "Respostas prontas" no topo de Interessados: as respostas para interessados são layouts do tipo "Interessados e
 * proposta" (Negócio › Layouts), então o atalho leva direto para lá, já filtrado por esse tipo (`?tipo=`). Sem
 * `LAYOUT_LER` a tela de Layouts não abre: o atalho não aparece.
 */
export function atalhoRespostasProntas(pode: (codigo: string) => boolean): ReactElement | undefined {
  if (!pode('LAYOUT_LER')) return undefined;
  return (
    <Botao rotulo="Respostas prontas" Icone={MessageSquareText} tipo="secundario"
      aoTocar={() => router.push('/treinador/layouts?tipo=INTERESSADO')} />
  );
}
