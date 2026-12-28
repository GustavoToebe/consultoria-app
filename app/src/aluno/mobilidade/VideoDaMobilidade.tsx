import { WifiOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Texto } from '../../ui/Texto';
import { VideoDoExercicio } from '../exercicio/VideoDoExercicio';

/**
 * O vídeo do item dentro do app: a peça do exercício do treino (o player só carrega depois de "Assistir aqui" e "Abrir no
 * YouTube" continua, sem token nem cookie). Sem internet diz isso no lugar do vídeo; o resto da mobilidade funciona.
 */
export function VideoDaMobilidade({ url, nome }: { url: string; nome: string }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { online } = useAluno();
  if (!online) {
    return (
      <View style={[estilos.semInternet, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <WifiOff size={20} color={cores.textoSuave} aria-hidden />
        <Texto variante="suave" style={estilos.texto}>O vídeo precisa de internet. O resto funciona sem ela.</Texto>
      </View>
    );
  }
  return (
    <VideoDoExercicio videoUrl={url} nome={nome} aoAbrirFora={(fora) => {
      void abrirLinkExterno(fora).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
    }} />
  );
}

const estilos = StyleSheet.create({
  semInternet: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  texto: { flex: 1 },
});
