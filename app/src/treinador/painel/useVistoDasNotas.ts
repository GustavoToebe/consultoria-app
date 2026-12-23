import { useState } from 'react';

import { desfazerNotaVista, marcarNotasVistas, marcarNotaVista, type AvisoDeNotaNoTreino } from '../../api/avisosDeNota';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';

/** O texto do aviso rápido depois de marcar (o "Desfazer" vem junto); `deDor`: as que o servidor manteve por falar em dor. */
export function textoDeMarcadas(n: number, deDor = 0): string {
  const marcadas = n === 0 ? 'Nenhuma nota marcada.' : n === 1 ? 'Nota marcada como vista.' : `${n} notas marcadas como vistas.`;
  return deDor ? `${marcadas} ${deDor === 1 ? '1 de dor continua' : `${deDor} de dor continuam`} na lista.` : marcadas;
}

/**
 * O "visto" das notas para ver (vale para a equipe toda), para o cartão do Início e o modal: `avisos` já traz a mudança na hora, sem
 * esperar o servidor (`pendentes`: o `vistoEm` que se espera de cada nota, até a lista recarregada concordar). Se a API recusar, vale
 * de novo o que ela tem e o erro vai ao aviso. Depois de marcar, o aviso rápido oferece "Desfazer". Uma nota por chamada (as de um
 * mesmo cartão vão juntas); "marcar todas" manda a lista de uma vez e o servidor deixa as de dor de fora.
 */
export function useVistoDasNotas(recebidos: readonly AvisoDeNotaNoTreino[] | null, aoAtualizar: () => void) {
  const { avisar } = useAviso();
  const [pendentes, setPendentes] = useState<ReadonlyMap<string, string | null>>(new Map());
  const discorda = (a: AvisoDeNotaNoTreino) => pendentes.has(a.id) && !!pendentes.get(a.id) !== !!a.vistoEm;

  const esperar = (ids: readonly string[], vistoEm: string | null) => setPendentes((antes) => new Map([...antes, ...ids.map((id) => [id, vistoEm] as const)]));
  const esquecer = (ids: readonly string[]) => setPendentes((antes) => new Map([...antes].filter(([id]) => !ids.includes(id))));
  // Ajuste na renderização (não efeito): a lista já diz o mesmo, e dali em diante vale só ela (um colega pode devolver a nota).
  const resolvidos = recebidos?.filter((a) => pendentes.has(a.id) && !discorda(a)).map((a) => a.id) ?? [];
  if (resolvidos.length) esquecer(resolvidos);

  /** Falhou: parte pode ter ido. A lista recarregada diz o que valeu. */
  const recusar = (ids: readonly string[], e: unknown) => {
    esquecer(ids);
    avisar(textoDoErro(e), 'perigo');
    aoAtualizar();
  };

  /** Volta para a lista: o "Desfazer" e o "Voltar para a lista" das já vistas. */
  const devolver = async (ids: readonly string[]) => {
    esperar(ids, null);
    try {
      await Promise.all(ids.map((id) => desfazerNotaVista(id)));
      avisar(ids.length === 1 ? 'A nota voltou para a lista.' : `${ids.length} notas voltaram para a lista.`);
      aoAtualizar();
    } catch (e) {
      recusar(ids, e);
    }
  };

  const avisarMarcadas = (ids: readonly string[], marcadas: number, deDor = 0) => {
    avisar(textoDeMarcadas(marcadas, deDor), 'neutro', ids.length ? { rotulo: 'Desfazer', aoTocar: () => void devolver(ids) } : undefined);
    aoAtualizar();
  };

  const marcar = async (ids: readonly string[]) => {
    esperar(ids, new Date().toISOString());
    try {
      await Promise.all(ids.map((id) => marcarNotaVista(id)));
      avisarMarcadas(ids, ids.length);
    } catch (e) {
      recusar(ids, e);
    }
  };

  const marcarTodas = async (ids: readonly string[]) => {
    esperar(ids, new Date().toISOString());
    try {
      const { marcadas, mantidasPorDor } = await marcarNotasVistas(ids);
      esquecer(mantidasPorDor);
      avisarMarcadas(ids.filter((id) => !mantidasPorDor.includes(id)), marcadas, mantidasPorDor.length);
    } catch (e) {
      recusar(ids, e);
    }
  };

  const avisos = recebidos?.map((a) => (discorda(a) ? { ...a, vistoEm: pendentes.get(a.id) ?? null, vistoPorNome: null } : a)) ?? null;
  return { avisos, marcar, marcarTodas, devolver };
}
