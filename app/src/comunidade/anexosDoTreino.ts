import { ErroApi } from '../api/cliente';
import { arquivoDaFotoDaSessao, midiasDaSessaoDoAlunoLogado } from '../api/rotas';
import type { MidiaDaSessao } from '../api/tipos';
import { fotosDoTreinoParaEscolher } from '../dominio/fotosDaPublicacao';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import { novoUid } from '../dominio/uid';
import { arquivoEmMemoria, carregarMidiaLocal, midiaLocalDisponivel } from '../offline/arquivoDeMidia';

/**
 * O que o "Publicar na comunidade" do treino concluído leva para a "Nova publicação" (rodada 2 do APK, item 7, 01/12).
 * Blob não cabe no endereço: fica aqui, em memória, e sai uma vez só, pela chave que vai no `?treino=` (sobra antiga de
 * outra abertura não gruda numa publicação qualquer). Nada vai ao disco.
 */
export interface AnexosDoTreino {
  /** O PNG do cartão (`data:`, o mesmo do "Baixar"), para anexar de novo depois de tirado; nulo se não deu para gerar. */
  cartao: string | null;
  /** A foto pendente do mural com o cartão, já enviada no toque; nula = não anexado (modelo "Com foto" ou envio recusado). */
  cartaoId: string | null;
  /** O cartão mostra a foto do treino (modelos com foto): ela é privada, então o cartão só vai se a pessoa anexar. */
  cartaoComFoto: boolean;
  sessaoId: string;
  /** As mídias do treino ainda no aparelho (a fila apaga depois do envio). */
  locais: readonly MidiaPendente[];
  /** O servidor já tem mídia desse treino. */
  noServidor: boolean;
}

let guardado: { chave: string; anexos: AnexosDoTreino } | null = null;

export function guardarAnexosDoTreino(anexos: AnexosDoTreino): string {
  const chave = novoUid();
  guardado = { chave, anexos };
  return chave;
}

/** Retira (uma vez) o que foi guardado com essa chave; qualquer outra chave descarta a sobra. */
export function retirarAnexosDoTreino(chave: string | undefined): AnexosDoTreino | null {
  const g = guardado;
  guardado = null;
  return g && chave && g.chave === chave ? g.anexos : null;
}

/** Uma foto do treino para marcar: `uri` é o que a miniatura mostra e o que vai, reduzido, ao mural. */
export interface FotoDoTreino {
  id: string;
  uri: string;
}

function lerComoDataUri(blob: Blob): Promise<string | null> {
  return new Promise((resolver) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(typeof leitor.result === 'string' ? leitor.result : null);
    leitor.onerror = () => resolver(null);
    leitor.readAsDataURL(blob);
  });
}

/**
 * As fotos do treino para escolher (nunca vídeo): as que ainda estão no aparelho (web: IndexedDB ou memória; celular: o arquivo) e
 * as que já subiram, lidas pelas rotas do próprio aluno (as do "Com foto" do cartão). Treino ainda na fila (404) ou sem
 * internet: só as do aparelho. Uma foto que não deu para ler fica de fora. Só lê: a foto do treino e a privacidade dela
 * não mudam (marcar envia uma CÓPIA reduzida ao mural).
 */
export async function fotosDoTreino(a: AnexosDoTreino, online: boolean): Promise<FotoDoTreino[]> {
  const doAparelho = a.locais.filter((m) => m.tipo === 'FOTO');
  await Promise.all(doAparelho.map((m) => carregarMidiaLocal(m.uriLocal)));
  const locais = doAparelho.filter((m) => midiaLocalDisponivel(m.uriLocal));
  let servidor: MidiaDaSessao[] = [];
  if (online && (a.noServidor || a.locais.some((m) => m.tipo === 'FOTO'))) {
    try {
      servidor = (await midiasDaSessaoDoAlunoLogado(a.sessaoId)).midias;
    } catch (erro) {
      // Com fotos no aparelho, a falha da lista não esconde as que já dá para mostrar.
      if (!(erro instanceof ErroApi && erro.status === 404) && !locais.length) throw erro;
    }
  }
  const lidas = await Promise.all(fotosDoTreinoParaEscolher(locais, servidor).map(async (id): Promise<FotoDoTreino | null> => {
    const local = locais.find((m) => m.id === id);
    if (local) {
      const blob = arquivoEmMemoria(local.uriLocal);
      const uri = blob ? await lerComoDataUri(blob) : local.uriLocal;
      return uri ? { id, uri } : null;
    }
    const uri = await arquivoDaFotoDaSessao(a.sessaoId, id).then(lerComoDataUri, () => null);
    return uri ? { id, uri } : null;
  }));
  return lidas.filter((f): f is FotoDoTreino => f !== null);
}
