import { Pause, Play, SkipBack, SkipForward } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useMusica } from '../../desktop/painelFlutuante';
import { textosDaMusica } from '../../dominio/painelFlutuante';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/**
 * O que está tocando no computador, no rodapé do painel ou na barra fina. Nada tocando, não ocupa lugar. O olho não o esconde:
 * não é dado de aluno, e na imagem aprovada ele continua à mostra.
 */
export function BlocoDaMusica({ barra }: { barra?: boolean }) {
  const { cores } = useTema();
  const { musica, falhou, agir } = useMusica();
  if (!musica) return null;
  const { tocando, podeAlternar, podeVoltar, podeAvancar } = musica;
  const { titulo, legenda } = textosDaMusica(musica);
  const recusa = `${musica.programa || 'O programa'} não aceita este comando agora.`;
  return (
    <View role="group" aria-label="Música" style={[barra ? estilos.naBarra : estilos.noPainel, { borderColor: cores.divisor }]}>
      <View style={estilos.textos}>
        {barra && falhou ? null : <Texto variante={barra ? 'suave' : 'corpo'} numberOfLines={1}>{titulo}</Texto>}
        {falhou ? <Texto accessibilityRole="alert" variante="pequeno" cor={cores.perigo} numberOfLines={1}>O programa não aceitou.</Texto>
          : !barra && legenda ? <Texto variante="pequeno" numberOfLines={1}>{legenda}</Texto> : null}
      </View>
      <IconeBotao Icone={SkipBack} rotulo="Música anterior" desabilitado={!podeVoltar} motivo={recusa} aoTocar={() => void agir('VOLTAR')} />
      <IconeBotao Icone={tocando ? Pause : Play} rotulo={tocando ? 'Pausar a música' : 'Tocar a música'} moldura desabilitado={!podeAlternar} motivo={recusa}
        aoTocar={() => void agir(tocando ? 'PAUSAR' : 'TOCAR')} />
      <IconeBotao Icone={SkipForward} rotulo="Próxima música" desabilitado={!podeAvancar} motivo={recusa} aoTocar={() => void agir('AVANCAR')} />
    </View>
  );
}

const estilos = StyleSheet.create({
  noPainel: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingLeft: espaco(1.5), paddingRight: espaco(0.5), paddingVertical: espaco(1) },
  // O fio separa o "Pausar" do foco do da música.
  naBarra: { flexDirection: 'row', alignItems: 'center', width: 280, borderLeftWidth: 1, paddingLeft: espaco(1.5), marginLeft: espaco(0.5) },
  textos: { flex: 1, minWidth: 0, marginRight: espaco(1) },
});
