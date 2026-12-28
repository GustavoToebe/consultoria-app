import type { TipoPlano } from '../../api/tipos';
import { buscarPlanoNaSessao, guardarPlanoSalvo } from '../plano/cacheDosPlanos';
import { chaveDoItem, lerItem, mudarItem, operacoesVivas } from '../plano/sessaoDaPasta';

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
