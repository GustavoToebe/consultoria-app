import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';

import { recorteFinal, type Enquadramento, type Tamanho } from '../../../dominio/enquadramento';
import { retangulosParaPintar, type RetanguloEmPixels, type Tarja } from '../../../dominio/tarjasDaFoto';
import { apagarTemporaria } from './fotosLocais';
import { prepararFoto, type FotoPronta, type LimitesDaReducao } from './prepararFoto';

/** JPEG com as tarjas pintadas: `uri` que o manipulador abre; `descartar` apaga o intermediário. */
export interface FotoPintada { uri: string; descartar: () => Promise<void> }

/** Pinta retângulos opacos num JPEG (base64), no aparelho: `PintorDeTarjas` (canvas na web, canvas no WebView no celular). */
export type Pintor = (jpegBase64: string, retangulos: readonly RetanguloEmPixels[]) => Promise<FotoPintada>;

/** Tarjas do "Ajustar foto" e quem as pinta. */
export interface Cobertura { tarjas: readonly Tarja[]; pintar: Pintor }

/**
 * Aplica o ajuste NO APARELHO, antes de qualquer envio: gira, recorta a janela do quadro (`recorteFinal`), pinta as tarjas
 * (frações do quadro, sólidas) e passa pela mesma redução do envio (maior lado, qualidade e teto de bytes do
 * `prepararFoto`, que reencoda em JPEG sem metadados). O que ficou fora do quadro ou sob a tarja não sai do celular.
 * `null` = sem ajuste e sem tarja: a foto já pronta vai como está, sem reencodar de novo. `tamanho` é o da foto como a
 * prévia a leu (o mesmo que o manipulador vê: a foto pronta não tem EXIF de orientação). `quadro` = recorta na proporção
 * dele (cartão do treino); `limites` = a redução, no lugar da do envio.
 */
export async function aplicarAjuste(
  uri: string, tamanho: Tamanho, ajuste: Enquadramento, cobertura?: Cobertura, opcoes: { quadro?: Tamanho; limites?: LimitesDaReducao } = {},
): Promise<FotoPronta | null> {
  const recorte = recorteFinal(ajuste, tamanho, opcoes.quadro);
  const tarjas = cobertura?.tarjas.length ? cobertura : null;
  if (!recorte && !tarjas) return null;
  // As ações valem na ordem das chamadas: o recorte é medido na foto já girada (horário, como a prévia).
  const inicio = ImageManipulator.manipulate(uri);
  const girada = recorte?.rotacao ? inicio.rotate(recorte.rotacao) : inicio;
  const recortada = recorte
    ? girada.crop({ originX: recorte.originX, originY: recorte.originY, width: recorte.width, height: recorte.height })
    : girada;
  const imagem = await recortada.renderAsync();
  try {
    if (!tarjas) return await prepararFoto(imagem, imagem.width, imagem.height, opcoes.limites);
    return await cobrir(imagem, tarjas, opcoes.limites);
  } finally {
    imagem.release();
  }
}

/**
 * A imagem já recortada vai ao pintor em JPEG de qualidade máxima (o canvas não guarda EXIF) e a pintada passa pelo
 * `prepararFoto`, como qualquer foto. Os intermediários (o JPEG sem tarja e o pintado) saem do cache em qualquer caso.
 */
async function cobrir(imagem: ImageRef, { tarjas, pintar }: Cobertura, limites?: LimitesDaReducao): Promise<FotoPronta> {
  const retangulos = retangulosParaPintar(tarjas, imagem.width, imagem.height);
  const salvo = await imagem.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  let pintada: FotoPintada | null = null;
  try {
    // Tudo ou nada: uma tarja que some na conversão para pixels deixaria parte da foto descoberta.
    if (!salvo.base64 || !retangulos.length || retangulos.length < tarjas.length) throw new Error('Não foi possível cobrir a foto. Tente de novo.');
    pintada = await pintar(salvo.base64, retangulos);
    return await prepararFoto(pintada.uri, imagem.width, imagem.height, limites);
  } finally {
    await apagarTemporaria(salvo.uri);
    await pintada?.descartar();
  }
}
