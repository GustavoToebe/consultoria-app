import type { TipoPlano } from '../../api/tipos';
import type { ResultadoDoItem } from '../../dominio/editorDaPasta';
import { buscarPlanoNaSessao, guardarPlanoSalvo } from '../plano/cacheDosPlanos';
import { chaveDoItem, lerItem, mudarItem, operacoesVivas } from '../plano/sessaoDaPasta';
import { publicarItemDaPasta } from '../plano/usePlanoEditor';

/**
 * O assistente mudou o rascunho no servidor: o editor aberto (ou guardado na sessão da pasta) e as listas passam a mostrar o
 * novo. `false` = o editor tem alteração não salva e ficou como estava (nada do que a pessoa digitou se perde).
 */
export async function relerRascunho(tipo: TipoPlano, planoId: string): Promise<boolean> {
  const chave = chaveDoItem(tipo, planoId);
  const d = await buscarPlanoNaSessao<unknown>(tipo, planoId, true);
  guardarPlanoSalvo(tipo, d);
  const vivo = operacoesVivas(chave);
  if (vivo) return vivo.receberDoServidor(d);
  if (lerItem(chave)?.pendente) return false;
  mudarItem(chave, { plano: d.plano, versao: d.plano.versao, estado: undefined, falha: null, conflito: false });
  return true;
}

/**
 * Publica o rascunho inteiro do plano pelo mesmo caminho do editor da pasta (com os erros e os avisos do validador).
 * `doChat.versao` (cartão de publicação): vai exatamente ela, e não a que o app tem agora, para nunca publicar um rascunho que
 * mudou depois do cartão. O cartão de alteração não traz versão: publica o rascunho de agora.
 */
export async function publicarRascunho(tipo: TipoPlano, planoId: string, confirmarAvisos: boolean, doChat: { mensagemId: string; versao?: number }): Promise<ResultadoDoItem> {
  const versao = doChat.versao ?? (await buscarPlanoNaSessao<unknown>(tipo, planoId, true)).plano.versao;
  const r = await publicarItemDaPasta(tipo, planoId, versao, confirmarAvisos, doChat);
  // O selo do editor aberto ("O aluno vê a versão N") muda junto; se reler falhar, a publicação já valeu.
  if (r.tipo === 'publicado') await relerRascunho(tipo, planoId).catch(() => undefined);
  return r;
}
