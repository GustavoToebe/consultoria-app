import {
  CalendarCheck, CalendarDays, ClipboardCheck, Droplet, Dumbbell, Flame, Footprints, House, MessagesSquare, PersonStanding, RefreshCw,
  Sparkles, Trophy, type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Text as TextoSvg } from 'react-native-svg';

import type { FaceDoEmblema, FamiliaDoEmblema } from '../api/gamificacaoTipos';
import { romano } from '../dominio/gamificacao';
import { useTema } from '../tema/TemaProvider';
import { COR_DA_RARIDADE, fontes } from '../tema/tokens';

/** Uma forma e um símbolo por família (desenho próprio, 100 × 100): dá para distinguir sem depender da cor. */
const DESENHOS: Record<FamiliaDoEmblema, { forma: string; Simbolo: LucideIcon }> = {
  PRESENCA: { forma: 'M50 4a46 46 0 1 1 0 92a46 46 0 1 1 0-92Z', Simbolo: CalendarCheck },
  SEQUENCIA: { forma: 'M50 3L97 50L50 97L3 50Z', Simbolo: Flame },
  SEMANA: { forma: 'M26 7H74Q93 7 93 26V74Q93 93 74 93H26Q7 93 7 74V26Q7 7 26 7Z', Simbolo: CalendarDays },
  RECORDE: { forma: 'M50 3L96 36L82 94H18L4 36Z', Simbolo: Trophy },
  SERIES: { forma: 'M27 7H73L97 50L73 93H27L3 50Z', Simbolo: Dumbbell },
  MOBILIDADE: { forma: 'M50 4C72 4 68 28 96 50C68 72 72 96 50 96C28 96 32 72 4 50C32 28 28 4 50 4Z', Simbolo: PersonStanding },
  CARDIO: { forma: 'M34 18H66A32 32 0 0 1 66 82H34A32 32 0 0 1 34 18Z', Simbolo: Footprints },
  CICLO: { forma: 'M31 5H69L95 31V69L69 95H31L5 69V31Z', Simbolo: RefreshCw },
  ACOMPANHAMENTO: { forma: 'M50 3L93 17V52C93 74 74 89 50 97C26 89 7 74 7 52V17Z', Simbolo: ClipboardCheck },
  TEMPO_DE_CASA: { forma: 'M9 95V46C9 21 27 5 50 5S91 21 91 46V95Z', Simbolo: House },
  TURMA: { forma: 'M15 8H85Q96 8 96 19V67Q96 78 85 78H63L50 96L37 78H15Q4 78 4 67V19Q4 8 15 8Z', Simbolo: MessagesSquare },
  DIARIO: { forma: 'M50 3C50 3 91 46 91 65C91 83 73 97 50 97S9 83 9 65C9 46 50 3 50 3Z', Simbolo: Droplet },
  SECRETO: { forma: 'M50 2L62 21L84 16L79 38L98 50L79 62L84 84L62 79L50 98L38 79L16 84L21 62L2 50L21 38L16 16L38 21Z', Simbolo: Sparkles },
};

/** A silhueta de cada família: a imagem de compartilhar desenha o mesmo emblema dentro do `Svg` dela. */
export const FORMA_DO_EMBLEMA = Object.fromEntries(Object.entries(DESENHOS).map(([familia, { forma }]) => [familia, forma])) as Record<FamiliaDoEmblema, string>;

type Props = {
  face: Pick<FaceDoEmblema, 'familia' | 'grau' | 'raridade'>;
  tamanho?: number;
  /** Ainda não conquistado: só o contorno tracejado, em cinza. */
  bloqueado?: boolean;
  /** Secreto ainda não conquistado: "?" no lugar do símbolo, sem revelar a família. */
  oculto?: boolean;
};

/**
 * O desenho de um emblema. É decorativo (`aria-hidden`): quem usa escreve o título e a raridade ao lado, ou dá o rótulo
 * no contêiner. O grau em romano aparece a partir de 48 px.
 */
export function Emblema({ face, tamanho = 64, bloqueado = false, oculto = false }: Props) {
  const { cores } = useTema();
  const { forma, Simbolo } = DESENHOS[oculto ? 'SECRETO' : face.familia];
  const tinta = bloqueado ? cores.textoSuave : '#FFFFFF';
  const fundo = bloqueado ? cores.superficie2 : COR_DA_RARIDADE[face.raridade];
  const comGrau = !oculto && tamanho >= 48;
  return (
    <View aria-hidden style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
        <Path d={forma} fill={fundo} stroke={bloqueado ? cores.bordaCampo : fundo} strokeWidth={bloqueado ? 3 : 1}
          strokeDasharray={bloqueado ? '6 5' : undefined} strokeLinejoin="round" />
        {oculto ? <TextoSvg x={50} y={66} textAnchor="middle" fontSize={46} fontFamily={fontes.semi} fill={tinta}>?</TextoSvg> : null}
        {comGrau ? <TextoSvg x={50} y={74} textAnchor="middle" fontSize={17} fontFamily={fontes.semi} fill={tinta}>{romano(face.grau)}</TextoSvg> : null}
      </Svg>
      {oculto ? null : (
        <View style={[estilos.simbolo, comGrau && { paddingBottom: tamanho * 0.14 }]}>
          <Simbolo size={Math.round(tamanho * 0.38)} color={tinta} />
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  simbolo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
