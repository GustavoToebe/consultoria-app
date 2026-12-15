import type { TomDaFaixa } from '../../dominio/semRegistro';
import { useTema } from '../../tema/TemaProvider';
import { corDoTomDoPerfil, tingido } from '../../tema/tokens';

/**
 * Cor de cada faixa do "Sem registro" no tema em uso (claro, areia ou escuro): âmbar e vermelho são as de situação; o laranja é
 * o da paleta irmã do perfil (`PALETA_SO_DO_PERFIL`, 4,5:1 como texto e longe do âmbar e do vermelho), com o fundo tingido
 * como o dos selos. Nunca uma cor fixa na tela.
 */
export function useCoresDasFaixas(): (tom: TomDaFaixa) => { cor: string; fundo: string } {
  const { cores, variante } = useTema();
  return (tom) => {
    if (tom === 'laranja') {
      const cor = corDoTomDoPerfil('LARANJA', variante);
      return { cor, fundo: tingido(cor, cores.superficie) };
    }
    return tom === 'atencao' ? { cor: cores.atencao, fundo: cores.atencaoSuave } : { cor: cores.perigo, fundo: cores.perigoSuave };
  };
}
