import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { arquivoDaFotoDaSessao, midiasDaSessaoDoAlunoLogado } from '../../api/rotas';
import { LARGURA_DO_CARTAO } from '../../dominio/cartaoDoTreino';
import type { MidiaPendente } from '../../dominio/midiaDoTreino';
import { arquivoEmMemoria, midiaLocalDisponivel } from '../../offline/arquivoDeMidia';
import { apagarTemporaria } from '../atualizacao/fotos/fotosLocais';

function lerComoDataUri(blob: Blob): Promise<string | null> {
  return new Promise((resolver) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(typeof leitor.result === 'string' ? leitor.result : null);
    leitor.onerror = () => resolver(null);
    leitor.readAsDataURL(blob);
  });
}

/** Celular: a foto do disco reduzida a 1080 de largura, em base64 (o `saveAsync` devolve; nada de `fetch`). */
async function doDisco(uri: string): Promise<string | null> {
  const imagem = await ImageManipulator.manipulate(uri).renderAsync();
  const pronta = imagem.width > LARGURA_DO_CARTAO ? await ImageManipulator.manipulate(imagem).resize({ width: LARGURA_DO_CARTAO }).renderAsync() : imagem;
  const salvo = await pronta.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  await apagarTemporaria(salvo.uri);
  return salvo.base64 ? `data:image/jpeg;base64,${salvo.base64}` : null;
}

/**
 * A primeira foto que o aluno escolheu para o treino, como data URI (o único jeito de ela entrar no SVG exportado: o SVG
 * como imagem não carrega `blob:` nem `file:`). Lida uma vez e guardada pela tela: a fila de envio apaga o arquivo do
 * aparelho assim que o servidor o aceita. Ordem: a do aparelho (web: o arquivo em memória; celular: o disco); senão, a do
 * servidor (a primeira foto pela ordem), que precisa de internet. Sem foto em lugar nenhum: `null` e o modelo "Com foto"
 * não aparece.
 */
export async function fotoDoCartao(p: { sessaoId: string; locais: readonly MidiaPendente[]; noServidor: boolean; online: boolean }): Promise<string | null> {
  const fotos = p.locais.filter((m) => m.tipo === 'FOTO').sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
  for (const foto of fotos) {
    if (!midiaLocalDisponivel(foto.uriLocal)) continue;
    const blob = arquivoEmMemoria(foto.uriLocal);
    const lida = blob ? await lerComoDataUri(blob) : await doDisco(foto.uriLocal).catch(() => null);
    if (lida) return lida;
  }
  if (!p.online || (!p.noServidor && !fotos.length)) return null;
  const { midias } = await midiasDaSessaoDoAlunoLogado(p.sessaoId);
  const primeira = midias.filter((m) => m.tipo === 'FOTO').sort((a, b) => a.ordem - b.ordem)[0];
  return primeira ? lerComoDataUri(await arquivoDaFotoDaSessao(p.sessaoId, primeira.id)) : null;
}
