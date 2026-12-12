import { ImageManipulator } from 'expo-image-manipulator';

import type { Enquadramento, Tamanho } from '../dominio/enquadramento';
import { LIMITES_FOTO_PERFIL, recorteDoAvatar } from '../dominio/fotoDePerfil';
import { prepararFoto, type FotoPronta } from '../aluno/atualizacao/fotos/prepararFoto';

/**
 * Recorta NO APARELHO o quadrado do avatar (`recorteDoAvatar`), girado, e passa pela mesma redução da foto de perfil
 * (512 px, JPEG sem metadados, teto do servidor). O mesmo caminho do `aplicarAjuste` do envio do aluno, com o quadro do
 * avatar e os limites da foto de perfil. `null` = foto já quadrada e sem ajuste: vai como está.
 */
export async function recortarFotoDePerfil(uri: string, tamanho: Tamanho, ajuste: Enquadramento): Promise<FotoPronta | null> {
  const recorte = recorteDoAvatar(ajuste, tamanho);
  if (!recorte) return null;
  const inicio = ImageManipulator.manipulate(uri);
  const girada = recorte.rotacao ? inicio.rotate(recorte.rotacao) : inicio;
  const recortada = await girada
    .crop({ originX: recorte.originX, originY: recorte.originY, width: recorte.width, height: recorte.height })
    .renderAsync();
  try {
    return await prepararFoto(recortada, recortada.width, recortada.height, LIMITES_FOTO_PERFIL);
  } finally {
    recortada.release();
  }
}
