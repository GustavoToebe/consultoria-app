import { useTema } from '../../tema/TemaProvider';
import { marcaParaPeca } from '../../tema/tokens';
import { useCorDoFormulario } from '../../ui/corDoFormulario';
import { IndicadorDeEtapas } from '../../ui/IndicadorDeEtapas';

/**
 * As partes da inscrição pública no `ui/IndicadorDeEtapas`, sempre com os nomes à vista: a atual na cor da marca da
 * consultoria (peça a 3:1 sobre o cartão, `marcaParaPeca`). No formulário de inscrição (`ui/corDoFormulario`, 23/12) a
 * parte concluída e o fio até a atual também vão na marca. A lista se chama "Parte N de M".
 */
export function PassosDaInscricao({ partes, atual, cor }: { partes: readonly string[]; atual: number; cor: string }) {
  const { cores } = useTema();
  const feita = useCorDoFormulario()?.peca;
  const total = partes.length;
  const etapas = partes.map((rotulo, i) => {
    const n = i + 1;
    return { etapa: n, rotulo, nomeAcessivel: `Parte ${n} de ${total}: ${rotulo}${n < atual ? ', concluída' : n === atual ? ', atual' : ''}` };
  });
  return <IndicadorDeEtapas etapas={etapas} atual={atual} modo="nomes" rotuloDaLista={`Parte ${atual} de ${total}`}
    pintura={{ atual: marcaParaPeca(cor, [cores.superficie]), feita }} />;
}
