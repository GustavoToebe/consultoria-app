import { ImageManipulator } from 'expo-image-manipulator';

import { recorteFinal, type Enquadramento, type Tamanho } from '../../../dominio/enquadramento';
import { prepararFoto, type FotoPronta } from './prepararFoto';

/**
 * Aplica o ajuste NO APARELHO, antes de qualquer envio: gira, recorta a janela do quadro (`recorteFinal`) e passa pela
 * mesma redução do envio (maior lado, qualidade e teto de bytes do `prepararFoto`, que reencoda em JPEG sem metadados). O
 * que ficou fora do quadro não sai do celular. `null` = sem ajuste: a foto já pronta vai como está, sem reencodar de novo.
 * `tamanho` é o da foto como a prévia a leu (o mesmo que o manipulador vê: a foto pronta não tem EXIF de orientação).
 */
export async function aplicarAjuste(uri: string, tamanho: Tamanho, ajuste: Enquadramento): Promise<FotoPronta | null> {
  const recorte = recorteFinal(ajuste, tamanho);
  if (!recorte) return null;
  // As ações valem na ordem das chamadas: o recorte é medido na foto já girada (horário, como a prévia).
  const inicio = ImageManipulator.manipulate(uri);
  const girada = recorte.rotacao ? inicio.rotate(recorte.rotacao) : inicio;
  const recortada = await girada
    .crop({ originX: recorte.originX, originY: recorte.originY, width: recorte.width, height: recorte.height })
    .renderAsync();
  try {
    return await prepararFoto(recortada, recortada.width, recortada.height);
  } finally {
    recortada.release();
  }
}
