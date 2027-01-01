import { ImageManipulator } from 'expo-image-manipulator';

import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../../aluno/atualizacao/fotos/fotosLocais';
import { FotoRecusada, prepararFoto, type FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { bytesPorPrint, legendasEscritas } from '../../dominio/aprenderComPosts';

/** O envio de "Ensinar com os seus posts". O teto de cada print depende de quantos são: o que passou dele encolhe só agora, com a conta fechada. */
export async function postsParaLer(legendas: readonly string[], prints: readonly FotoPronta[]): Promise<FormData> {
  const dados = new FormData();
  for (const legenda of legendasEscritas(legendas)) dados.append('legenda', legenda);
  const bytesMaximo = bytesPorPrint(prints.length);
  for (const [i, print] of prints.entries()) {
    if (print.bytes <= bytesMaximo) { await anexarFoto(dados, print); continue; }
    const imagem = await ImageManipulator.manipulate(print.uri).renderAsync();
    const menor = await prepararFoto(imagem, imagem.width, imagem.height, { bytesMaximo })
      .catch((e: unknown) => { throw e instanceof FotoRecusada ? new FotoRecusada(`Print ${i + 1}: ${e.message}`, e.motivo) : e; });
    await anexarFoto(dados, menor);
    await apagarTemporaria(menor.uri);
  }
  return dados;
}

/** Tira do cache do celular os prints que saíram da tela. Na web é só memória. */
export const descartarPrints = (prints: readonly FotoPronta[]) => void Promise.all(prints.map((p) => apagarTemporaria(p.uri)));
