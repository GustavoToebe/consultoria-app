import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { arquivoDaFotoDaSessao, midiasDaSessaoDoAlunoLogado } from '../../api/rotas';
import { LARGURA_DO_CARTAO } from '../../dominio/cartaoDoTreino';
import type { MidiaPendente } from '../../dominio/midiaDoTreino';
import { arquivoEmMemoria, carregarMidiaLocal, midiaLocalDisponivel } from '../../offline/arquivoDeMidia';
import { apagarTemporaria } from '../atualizacao/fotos/fotosLocais';
import type { FotoPronta } from '../atualizacao/fotos/prepararFoto';

function lerComoDataUri(blob: Blob): Promise<string | null> {
  return new Promise((resolver) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(typeof leitor.result === 'string' ? leitor.result : null);
    leitor.onerror = () => resolver(null);
    leitor.readAsDataURL(blob);
  });
}

/** Celular: a foto do disco em base64 (o `saveAsync` devolve; nada de `fetch`), reduzida a `larguraMaxima` se for passada. */
async function doDisco(uri: string, larguraMaxima = Infinity): Promise<string | null> {
  const imagem = await ImageManipulator.manipulate(uri).renderAsync();
  const pronta = imagem.width > larguraMaxima ? await ImageManipulator.manipulate(imagem).resize({ width: larguraMaxima }).renderAsync() : imagem;
  const salvo = await pronta.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  await apagarTemporaria(salvo.uri);
  return salvo.base64 ? `data:image/jpeg;base64,${salvo.base64}` : null;
}

/**
 * A foto escolhida (ou ajustada) na tela do cartão, já reduzida e sem EXIF, como data URI. No celular o arquivo temporário
 * do manipulador é apagado aqui: a foto só fica na memória da tela.
 */
export async function fotoProntaComoDataUri(foto: FotoPronta): Promise<string> {
  const lida = foto.arquivo ? await lerComoDataUri(foto.arquivo) : await doDisco(foto.uri).finally(() => apagarTemporaria(foto.uri));
  if (!lida) throw new Error('foto não lida');
  return lida;
}

/**
 * A primeira foto que o aluno escolheu para o treino, como data URI (o único jeito de ela entrar no SVG exportado: o SVG
 * como imagem não carrega `blob:` nem `file:`). Lida uma vez e guardada pela tela: a fila de envio apaga o arquivo do
 * aparelho assim que o servidor o aceita. Ordem: a do aparelho (web: o IndexedDB ou a memória; celular: o disco); senão, a do
 * servidor (a primeira foto pela ordem), que precisa de internet. Sem foto em lugar nenhum: `null` e os modelos com
 * foto só aparecem se o aluno escolher uma na tela.
 */
export async function fotoDoCartao(p: { sessaoId: string; locais: readonly MidiaPendente[]; noServidor: boolean; online: boolean }): Promise<string | null> {
  const fotos = p.locais.filter((m) => m.tipo === 'FOTO').sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
  for (const foto of fotos) {
    await carregarMidiaLocal(foto.uriLocal);
    if (!midiaLocalDisponivel(foto.uriLocal)) continue;
    const blob = arquivoEmMemoria(foto.uriLocal);
    const lida = blob ? await lerComoDataUri(blob) : await doDisco(foto.uriLocal, LARGURA_DO_CARTAO).catch(() => null);
    if (lida) return lida;
  }
  if (!p.online || (!p.noServidor && !fotos.length)) return null;
  const { midias } = await midiasDaSessaoDoAlunoLogado(p.sessaoId);
  const primeira = midias.filter((m) => m.tipo === 'FOTO').sort((a, b) => a.ordem - b.ordem)[0];
  return primeira ? lerComoDataUri(await arquivoDaFotoDaSessao(p.sessaoId, primeira.id)) : null;
}
