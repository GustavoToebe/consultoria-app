import { useWindowDimensions } from 'react-native';

import type { VideoProprio } from '../../api/tipos';
import { VideoDoTreino, type FonteDoVideo } from '../../treinador/treinoConcluido/VideoDoTreino';

export type VideoParaVer = Pick<VideoProprio, 'videoId' | 'duracaoSegundos'> & { buscar: () => Promise<FonteDoVideo> };

/** Mais alto que o 16:9: o vídeo do celular costuma ser em pé. Com teto para a ação e o texto em volta não saírem da tela. */
const ALTURA_MAXIMA = 480;

/** Vídeo que o treinador enviou: mudo, em repetição, baixado só no toque. */
export function VideoProprioDoExercicio({ video, jaAberto }: { video: VideoParaVer; jaAberto?: boolean }) {
  const { height } = useWindowDimensions();
  return <VideoDoTreino midia={{ id: video.videoId, duracaoSegundos: video.duracaoSegundos }} buscarLink={video.buscar} emRepeticao jaAberto={jaAberto} textoSemArquivo="Este vídeo não está mais disponível."
    altura={Math.min(ALTURA_MAXIMA, Math.round(height * (jaAberto ? 0.6 : 0.4)))} />;
}
