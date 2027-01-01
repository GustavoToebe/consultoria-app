import { useRef, useState } from 'react';

import type { JanelaDeCorte } from '../../dominio/cortarVideo';
import type { MidiaEscolhida } from '../../dominio/salvarTreino';
import { VideoRecusado } from '../../dominio/videoDoExercicio';
import { cortarVideoDoTreino, escolherVideoDaGaleria, midiaDoVideo, videoPedeCorte, type VideoDaGaleria } from './escolherMidia';
import { FolhaDeCorte } from './FolhaDeCorte';

/**
 * Vídeo curto da galeria com o corte de até 30 s (Salvar treino e tentativa do campeonato). `escolher` devolve o vídeo que já
 * cabe, ou `null` quando a pessoa desistiu ou quando o corte abriu: aí o trecho chega por `aoCortar`. Quem usa confere os
 * limites (`problemaDaMidia`), apaga o cortado que recusar e põe `folhaDeCorte` na tela (dentro da `Folha`, se houver uma aberta).
 */
export function useVideoComCorte(aoCortar: (cortado: MidiaEscolhida) => void) {
  // `cortando` = o corte do vídeo que espera o trecho está rodando. Só na web há progresso e dá para interromper.
  const [paraCortar, setParaCortar] = useState<VideoDaGaleria | null>(null);
  const [cortando, setCortando] = useState(false);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const cancelar = useRef<AbortController | null>(null);

  const escolher = async (): Promise<MidiaEscolhida | null> => {
    const v = await escolherVideoDaGaleria();
    if (!v) return null;
    // Acima de 30 s (e com como cortar): a folha abre e o vídeo só entra depois do corte; senão segue como sempre.
    if (!(await videoPedeCorte(v))) return midiaDoVideo(v);
    setErro(null);
    setParaCortar(v);
    return null;
  };
  const usarTrecho = async (janela: JanelaDeCorte) => {
    if (!paraCortar || cortando) return;
    const controle = new AbortController();
    cancelar.current = controle;
    setCortando(true);
    setErro(null);
    try {
      aoCortar(await cortarVideoDoTreino(paraCortar, janela, setProgresso, controle.signal));
      setParaCortar(null);
    } catch (e) {
      if (!controle.signal.aborted) setErro(e instanceof VideoRecusado && e.motivo === 'grande' ? e.message : 'Não deu para cortar o vídeo. Tente de novo ou escolha outro trecho.');
    } finally {
      setCortando(false);
      setProgresso(null);
    }
  };
  const desistir = () => {
    cancelar.current?.abort();
    setParaCortar(null);
  };

  return {
    escolher,
    folhaDeCorte: (
      <FolhaDeCorte aberta={paraCortar !== null} uri={paraCortar?.uri ?? ''} duracaoMs={Math.round((paraCortar?.duracaoSegundos ?? 0) * 1000)}
        cortando={cortando} progresso={progresso} cancelavel={!!paraCortar?.arquivo} erro={erro} aoUsar={(j) => void usarTrecho(j)} aoCancelar={desistir} />
    ),
  };
}
