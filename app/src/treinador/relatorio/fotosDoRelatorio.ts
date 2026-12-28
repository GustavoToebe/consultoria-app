import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { baixarArquivoDaFoto, fotosDoAluno } from '../../api/rotas';
import { apagarTemporaria } from '../../aluno/atualizacao/fotos/fotosLocais';
import { datasDaPosicao, posicoesDe, primeiraEUltima } from '../../dominio/comparacaoDeFotos';
import { noPeriodo, type Periodo } from '../../dominio/periodoDaEvolucao';
import type { FotoDoRelatorio } from '../../dominio/relatorioDoAluno';
import { verFotoDoAluno } from '../../fotos/verFoto';
import { lerComoDataUri } from '../../pdf/logo';

/** No papel a foto sai com até ~8 cm: 700 px bastam, e o documento não fica pesado. */
const LARGURA_NO_PDF = 700;

/** Data URI reduzido (JPEG). Na web a CSP não deixa dar `fetch` em `blob:`, então o arquivo passa por data URI, como a logo. */
async function reduzida(arquivo: Blob): Promise<string | null> {
  const original = await lerComoDataUri(arquivo);
  if (!original) return null;
  const imagem = await ImageManipulator.manipulate(original).renderAsync();
  const menor = imagem.width > LARGURA_NO_PDF ? await ImageManipulator.manipulate(imagem).resize({ width: LARGURA_NO_PDF }).renderAsync() : imagem;
  const salvo = await menor.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  await apagarTemporaria(salvo.uri);
  return salvo.base64 ? `data:image/jpeg;base64,${salvo.base64}` : null;
}

/**
 * A primeira e a última foto de cada posição no período. A lista e cada arquivo passam pela API (permissão). `paraOPdf` baixa pela
 * rota que audita quem baixou (`FOTO_BAIXADA`); a prévia só vê. Uma foto que falha vira "não carregada" no lugar dela; a lista que
 * falha é erro de quem chama.
 */
export async function fotosDoRelatorio(alunoId: string, periodo: Periodo, paraOPdf = false): Promise<FotoDoRelatorio[]> {
  const doPeriodo = (await fotosDoAluno(alunoId)).filter((f) => noPeriodo(f.data, periodo));
  const escolhidas = posicoesDe(doPeriodo).flatMap((p) => primeiraEUltima(datasDaPosicao(p.fotos))
    .flatMap((data) => p.fotos.filter((f) => f.data === data).slice(0, 1)).map((f) => ({ ...f, posicao: p.rotulo })));
  return Promise.all(escolhidas.map(async (f) => ({
    posicao: f.posicao, data: f.data, uri: await (paraOPdf ? baixarArquivoDaFoto(alunoId, f.fotoId) : verFotoDoAluno(alunoId, f)).then(reduzida).catch(() => null),
  })));
}
