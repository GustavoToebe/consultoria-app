import { StyleSheet, View } from 'react-native';

import { ehPadrao, PASSO_DO_ZOOM, type Enquadramento, type Sentido } from '../../dominio/enquadramento';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Interruptor } from '../../ui/Campos';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { ControlesDoEnquadramento, SetasDeMover } from '../ControlesDoEnquadramento';

/** A foto tocada na prévia, com o ajuste que está valendo. */
export interface FotoDaVez {
  rotulo: string;
  ajuste: Enquadramento;
  /** Fatores de zoom até onde ela (ou o grupo, com "juntas") pode ir. */
  limites: { minimo: number; maximo: number };
  /** Os ajustes que o "Restaurar" desfaz (o grupo inteiro, com "juntas"). */
  ajustes: readonly Enquadramento[];
  /** Ligado ou não; `null` = não vale aqui (sem moldura, o quadro é o da imagem). */
  inteira: boolean | null;
}

/** Aba "Ajustar" da folha "Criar imagem": a foto tocada e, recolhido, o que quase ninguém precisa. */
export function AbaDeAjustar({ parada, foto, duas, juntas, aoZoom, aoGirar, aoRestaurar, aoMexer, aoMudarJuntas, aoMudarInteira, aoMover }: {
  /** As fotos ainda não abriram: nada se ajusta, e o porquê está embaixo da prévia. */
  parada: boolean;
  foto: FotoDaVez | null;
  duas: boolean;
  juntas: boolean;
  /** Fator sobre o zoom de agora; `dizer`: o leitor de tela ouve o zoom novo. */
  aoZoom: (fator: number, dizer?: boolean) => void;
  aoGirar: (sentido: Sentido) => void;
  aoRestaurar: () => void;
  aoMexer: (ativo: boolean) => void;
  aoMudarJuntas: (juntas: boolean) => void;
  aoMudarInteira: (inteira: boolean) => void;
  aoMover: (direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1) => void;
}) {
  const { cores } = useTema();
  return (
    <View style={estilos.aba}>
      {foto ? (
        <View testID="controles-da-foto" role="group" accessibilityLabel={`Ajustar foto de ${foto.rotulo}`} style={estilos.pilha}>
          <Texto variante="rotulo" cor={cores.texto}>Foto de {foto.rotulo}</Texto>
          <ControlesDoEnquadramento
            zoom={foto.ajuste.zoom}
            minimo={foto.ajuste.zoom * foto.limites.minimo}
            maximo={foto.ajuste.zoom * foto.limites.maximo}
            padrao={foto.ajustes.every(ehPadrao)}
            motivoDoMinimo="Menos que isso deixaria uma faixa vazia na foto."
            aoZoom={(z) => aoZoom(z / foto.ajuste.zoom)}
            aoPasso={(d) => aoZoom((foto.ajuste.zoom + d * PASSO_DO_ZOOM) / foto.ajuste.zoom, true)}
            aoGirar={aoGirar}
            aoRestaurar={aoRestaurar}
            aoMexer={aoMexer}
          />
        </View>
      ) : parada ? null : <Texto variante="suave">Toque numa foto da prévia para aproximar, mover ou girar.</Texto>}
      <SecaoRecolhivel titulo="Mais ajustes" resumo={juntas ? 'As fotos se mexem juntas' : undefined}>
        <Interruptor rotulo={duas ? 'Mexer nas duas juntas' : 'Mexer em todas juntas'} valor={juntas} aoMudar={aoMudarJuntas} />
        {foto && foto.inteira !== null ? <Interruptor rotulo="Ver a foto inteira" valor={foto.inteira} aoMudar={aoMudarInteira} /> : null}
        {foto ? <SetasDeMover aoMover={aoMover} /> : null}
      </SecaoRecolhivel>
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  pilha: { gap: espaco(1) },
});
