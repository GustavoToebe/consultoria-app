import * as ImagePicker from 'expo-image-picker';

import { AVATAR_LADO_MAXIMO, AVATAR_MAXIMO } from '../../dominio/agente';
import { prepararFoto } from '../../aluno/atualizacao/fotos/prepararFoto';
import { anexarLogo } from '../marca/anexarLogo';

/**
 * Abre a galeria e devolve o formulário pronto para o `PUT` do avatar; `null` se a pessoa desistiu. A imagem que já cabe nos
 * limites da API vai como está (o PNG guarda a transparência); a maior é reduzida e vira JPEG.
 */
export async function escolherImagemDoAgente(): Promise<FormData | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false, exif: false });
  const a = r.canceled ? undefined : r.assets[0];
  if (!a) return null;
  const dados = new FormData();
  const tipo = a.mimeType;
  const lado = Math.max(a.width, a.height);
  if ((tipo === 'image/png' || tipo === 'image/jpeg') && a.fileSize && a.fileSize <= AVATAR_MAXIMO && lado > 0 && lado <= AVATAR_LADO_MAXIMO) {
    await anexarLogo(dados, a, tipo);
    return dados;
  }
  const foto = await prepararFoto(a.uri, a.width, a.height, { lados: [AVATAR_LADO_MAXIMO, 384, 256], bytesMaximo: AVATAR_MAXIMO });
  await anexarLogo(dados, { uri: foto.uri, file: foto.arquivo }, 'image/jpeg');
  return dados;
}
