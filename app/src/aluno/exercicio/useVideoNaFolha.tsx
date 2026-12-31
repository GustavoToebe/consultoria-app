import { useState } from 'react';

import { semRede } from '../../api/cliente';
import { idDoYoutube } from '../../dominio/comunidade';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Folha } from '../../ui/Folha';
import { VideoDoExercicio } from './VideoDoExercicio';

/**
 * O botão de vídeo no celular (exercício do treino e coleta de avaliação): o do YouTube abre numa folha por cima, sem
 * desmontar a tela (o que foi digitado, a rolagem e o descanso ficam); o player só monta no "Assistir aqui". Outro link
 * abre fora. A rede é lida no toque, pelo aparelho: o `online` do `AlunoProvider` pode ficar falso com internet.
 *
 * `naPagina`: o vídeo entra no lugar (quem chama troca o rótulo e o botão fecha), sem folha. É o do convite público: a
 * folha mexe no histórico, e a tela que tirou o `#codigo=` do endereço remontaria como "convite inválido".
 */
export function useVideoNaFolha(videoUrl: string | null, titulo: string, nome?: string, naPagina = false) {
  const { avisar } = useAviso();
  const [aberto, setAberto] = useState(false);
  const abrirFora = (url: string | null) => {
    void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  };
  const abrir = () => {
    if (!idDoYoutube(videoUrl)) return abrirFora(videoUrl);
    if (naPagina && aberto) return setAberto(false);
    void semRede().then((sem) => (sem ? avisar('O vídeo precisa de internet.') : setAberto(true)));
  };
  const video = videoUrl ? <VideoDoExercicio videoUrl={videoUrl} nome={nome ?? titulo} aoAbrirFora={abrirFora} /> : null;
  const folha = naPagina ? (aberto ? video : null) : video ? (
    <Folha visivel={aberto} titulo={titulo} subtitulo={nome} aoFechar={() => setAberto(false)}>{video}</Folha>
  ) : null;
  return { abrir, abrirFora, folha, abertoNaPagina: naPagina && aberto };
}
