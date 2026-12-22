import { buscarNaTaco } from '../../api/rotas';
import type { Alimento } from '../../api/tipos';
import { buscaDoAlimento, sugerir, type Sugestao } from '../../dominio/sugestaoDoPronto';
import { alimentoDaTaco, BUSCA_MINIMA_DA_TACO, emLotes, tacoDaBusca } from '../../dominio/taco';
import { ehSegura } from '../../dominio/trazerPronto';
import { useSessao } from '../../sessao/SessaoProvider';
import { useCarregar } from '../../ui/useCarregar';

/** Termos procurados sozinhos por leitura (o resto se acha no "Escolher da biblioteca") e quantos de cada vez. */
const TERMOS = 20;
const POR_VEZ = 5;

/**
 * Sugestão da TACO para os alimentos que a biblioteca da consultoria não tem (conferência do "Trazer pronto"), só com
 * `BIBLIOTECA_LER`. Vai à nossa API só o nome do alimento; busca que falha é só um termo sem sugestão.
 */
export function useSugestaoDaTaco(termos: readonly string[]) {
  const { pode } = useSessao();
  const procurados = termos.slice(0, TERMOS);
  const chave = procurados.length && pode('BIBLIOTECA_LER') ? `taco-do-pronto:${procurados.join('\n')}` : null;
  const { dados, carregando } = useCarregar(chave, async () => {
    const achadas = new Map<string, Sugestao<Alimento>>();
    for (const lote of emLotes(procurados, POR_VEZ)) {
      await Promise.all(lote.map(async (termo) => {
        const busca = buscaDoAlimento(termo);
        const pagina = busca.length < BUSCA_MINIMA_DA_TACO ? null : await buscarNaTaco(busca).catch(() => null);
        const s = pagina && sugerir(termo, tacoDaBusca(pagina).itens, 'ALIMENTO');
        if (s && ehSegura(s.nota)) achadas.set(termo, { item: alimentoDaTaco(s.item), nota: s.nota });
      }));
    }
    return achadas;
  });
  return (termo: string): Sugestao<Alimento> | 'procurando' | null => dados?.get(termo) ?? (carregando && procurados.includes(termo) ? 'procurando' : null);
}
