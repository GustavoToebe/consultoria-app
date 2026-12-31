import type { ComponentProps } from 'react';
import { Text as TextoNativo } from 'react-native';

import { partesDosLados } from '../dominio/aparelho';
import { fontes } from '../tema/tokens';
import { Texto } from './Texto';

/** "Aparelho: Máquina 1 · Cada lado: 10 kg em cima …" no histórico e no "Ver treino" (`montagensDoAparelho`), com o nome do lado mais forte. */
export function TextoDoAparelho({ texto, ...resto }: Omit<ComponentProps<typeof Texto>, 'children'> & { texto: string }) {
  return (
    <Texto variante="pequeno" {...resto}>
      {partesDosLados(`Aparelho: ${texto}`).map((p, i) => (p.destaque ? <TextoNativo key={i} style={{ fontFamily: fontes.semi }}>{p.texto}</TextoNativo> : p.texto))}
    </Texto>
  );
}
