import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** Cada algarismo (e os dois pontos) da Geist Mono ocupa 0,6 do corpo. */
const LARGURA_DO_ALGARISMO = 0.6;

/**
 * O tempo que se lê de longe: o maior corpo em que o texto cabe em `largura`, até `teto`. Por isso não cresce com a letra grande
 * do aparelho nem com o tamanho de texto da pessoa: já usa o espaço todo, e "1:02:15" nunca corta. `tempo` é o mesmo por extenso.
 */
export function TempoGigante({ texto, tempo, largura, teto, cor }: { texto: string; tempo: string; largura: number; teto: number; cor?: string }) {
  const { fatorTexto } = useTema();
  const corpo = Math.floor(Math.min(teto, largura / (texto.length * LARGURA_DO_ALGARISMO)));
  return (
    <Texto numerico accessibilityRole="timer" accessibilityLabel={tempo} aria-live="off" allowFontScaling={false} numberOfLines={1} cor={cor}
      style={{ fontFamily: fontes.negrito, fontSize: corpo / fatorTexto, lineHeight: (corpo * 1.15) / fatorTexto, letterSpacing: 0, textAlign: 'center' }}>
      {texto}
    </Texto>
  );
}
