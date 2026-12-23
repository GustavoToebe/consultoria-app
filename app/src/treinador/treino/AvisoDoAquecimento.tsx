import type { Configuracao, Serie } from '../../api/tipos';
import { aquecimentosParaLimpar } from '../../dominio/camposDoAquecimento';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';

/** Conteúdo gravado antes de 23/12, com esforço, técnica ou descanso no aquecimento: abre como está, e um toque limpa tudo. */
export function AvisoDoAquecimento({ series, config, aoLimpar }: { series: readonly Serie[]; config: Configuracao; aoLimpar: () => void }) {
  const quantas = aquecimentosParaLimpar(series, config);
  if (quantas === 0) return null;
  return (
    <Alerta tom="atencao"
      titulo={quantas === 1 ? '1 série de aquecimento para ajustar' : `${quantas} séries de aquecimento para ajustar`}
      texto="Aquecimento não leva RIR, técnica nem descanso. Repetições, carga e observação continuam como estão.">
      <Botao rotulo="Limpar aquecimentos" tipo="secundario" aoTocar={aoLimpar} style={{ alignSelf: 'flex-start' }} />
    </Alerta>
  );
}
