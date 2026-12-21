import { useCallback, useState } from 'react';

import { desfazerNotaVista, marcarNotasVistas, marcarNotaVista } from '../../api/avisosDeNota';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';

/** O texto do aviso rápido depois de marcar (o "Desfazer" vem junto). */
export const textoDeMarcadas = (n: number) => (n === 1 ? 'Nota marcada como vista.' : `${n} notas marcadas como vistas.`);

/**
 * "Marcar como vista" das notas para ver (vale para a equipe toda): a nota sai da lista na hora (`ocultas`, sem esperar o
 * servidor) e, se a API recusar, volta com o erro no aviso. Depois do sucesso o aviso rápido oferece "Desfazer" e o bloco recarrega
 * (`aoAtualizar`) para trazer o que a equipe marcou. Uma nota por chamada (as de um mesmo aluno e dia vão juntas); "marcar todas"
 * manda a lista de uma vez.
 */
export function useVistoDasNotas(aoAtualizar: () => void) {
  const { avisar } = useAviso();
  const [ocultas, setOcultas] = useState<ReadonlySet<string>>(new Set());

  const ocultar = useCallback((ids: readonly string[], sim: boolean) => setOcultas((antes) => {
    const novo = new Set(antes);
    for (const id of ids) {
      if (sim) novo.add(id);
      else novo.delete(id);
    }
    return novo;
  }), []);

  const desfazer = useCallback(async (ids: readonly string[]) => {
    try {
      await Promise.all(ids.map((id) => desfazerNotaVista(id)));
      ocultar(ids, false);
      aoAtualizar();
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    }
  }, [aoAtualizar, avisar, ocultar]);

  const depoisDeMarcar = useCallback((ids: readonly string[], marcadas: number) => {
    avisar(textoDeMarcadas(marcadas), 'neutro', { rotulo: 'Desfazer', aoTocar: () => void desfazer(ids) });
    aoAtualizar();
  }, [aoAtualizar, avisar, desfazer]);

  const marcar = useCallback(async (ids: readonly string[]) => {
    ocultar(ids, true);
    try {
      await Promise.all(ids.map((id) => marcarNotaVista(id)));
      depoisDeMarcar(ids, ids.length);
    } catch (e) {
      ocultar(ids, false);
      avisar(textoDoErro(e), 'perigo');
    }
  }, [avisar, depoisDeMarcar, ocultar]);

  const marcarTodas = useCallback(async (ids: readonly string[]) => {
    ocultar(ids, true);
    try {
      const { marcadas } = await marcarNotasVistas(ids);
      depoisDeMarcar(ids, marcadas);
    } catch (e) {
      ocultar(ids, false);
      avisar(textoDoErro(e), 'perigo');
    }
  }, [avisar, depoisDeMarcar, ocultar]);

  return { ocultas, marcar, marcarTodas };
}
