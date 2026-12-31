import { Play } from 'lucide-react-native';
import { useId } from 'react';
import { View } from 'react-native';

import { idDoYoutube } from '../../dominio/comunidade';
import { erroDoVideo, videoValido } from '../../dominio/video';
import { useTema } from '../../tema/TemaProvider';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { MiniaturaDoYoutube } from '../../ui/MiniaturaDoYoutube';
import { Texto } from '../../ui/Texto';
import { estilosDaMidia, type PecasDaMidia } from './ColunasDeMidia';

// O editor de mobilidade lê a miniatura daqui; a peça agora mora em `ui/`.
export { miniaturaDoYoutube } from '../../ui/MiniaturaDoYoutube';

export const DICA_DO_VIDEO = 'Cole o link do vídeo (youtube.com ou youtu.be)';

/**
 * "Vídeo do YouTube" na folha do exercício, nas três linhas do bloco "Vídeo e imagem" (`ColunasDeMidia`). Mídia: sem link (ou com um
 * link que não é de um vídeo), a área tracejada com o play; com link do YouTube reconhecido, a miniatura, que abre o vídeo
 * em outra aba. Ação: o campo "Link do YouTube" (sempre à vista; apagar o link remove o vídeo ao salvar). Dicas: a dica do
 * link ou, com o link inválido, o erro no lugar dela, logo abaixo do campo.
 */
export function usePecasDoVideo({ valor, aoMudar, erroDaApi, nome }: {
  valor: string; aoMudar: (v: string) => void; erroDaApi?: string | null; nome: string;
}): PecasDaMidia {
  const { cores } = useTema();
  const idDaDica = useId();
  const link = valor.trim();
  const id = link && videoValido(link) ? idDoYoutube(link) : null;
  const erro = erroDaApi ?? erroDoVideo(valor);
  return {
    rotulo: 'Vídeo do YouTube',
    midia: id ? <MiniaturaDoYoutube key={id} id={id} titulo={nome.trim() || 'Vídeo do exercício'} /> : (
      <View aria-hidden style={[estilosDaMidia.vazia, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
        <View style={[estilosDaMidia.icone, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]}>
          <Play size={16} color={cores.textoSuave} fill={cores.textoSuave} />
        </View>
      </View>
    ),
    // O erro vai às dicas (embaixo do campo, no lugar da dica): a caixa fica na linha do botão da imagem também com erro.
    acao: (
      <Campo rotulo="Link do YouTube" valor={valor} aoMudar={aoMudar} erro={erro} erroSemTexto ajudaForaDoCampo={{ id: idDaDica, texto: DICA_DO_VIDEO }}
        placeholder="https://youtu.be/…" autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off"
        keyboardType="url" inputMode="url" maxLength={500} />
    ),
    // O campo aponta para cá (`aria-describedby`) com a dica ou com o erro.
    dicas: <View nativeID={idDaDica}>{erro ? <MensagemDeErro erro={erro} /> : <Texto variante="pequeno">{DICA_DO_VIDEO}</Texto>}</View>,
  };
}
