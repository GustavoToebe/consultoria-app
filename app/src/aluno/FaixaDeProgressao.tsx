import { TrendingUp, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { fundoPintado, superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';
import { LARGURA_DA_FAIXA_DA_SERIE } from '../ui/pinturaDaSerie';

/**
 * A frase da progressão em âmbar (ícone `TrendingUp` e texto), no padrão pintado dos avisos (C04, 08/12: o texto pequeno não
 * era visto). `caixa` = bloco de raio dos controles dentro do cartão aberto; `rodape` = faixa fina na base de um cartão (a
 * linha da série feita, o bloco da carga de trabalho), de ponta a ponta e separada do corpo por uma linha de 1 px: quem usa
 * põe o cartão com `overflow: 'hidden'` ou deixa o `CartaoDaSerie` arredondar a base (`rodape`). `Icone` troca o ícone (o aviso da série sem carga usa o mesmo molde). `semFaixa`: o cartão não tem a faixa
 * lateral da série (o bloco da carga de trabalho), então o texto alinha com o corpo.
 */
export function FaixaDeProgressao({ texto, forma, semFaixa = false, Icone = TrendingUp }: { texto: string; forma: 'caixa' | 'rodape'; semFaixa?: boolean; Icone?: LucideIcon }) {
  const { cores, variante } = useTema();
  const pintado = superficiePintada(cores.atencao, cores.superficie, variante, cores);
  const caixa = forma === 'caixa';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        estilos.base,
        fundoPintado(pintado),
        caixa ? { borderWidth: 1, borderColor: pintado.borda, borderRadius: RAIO_CONTROLE, padding: espaco(1.25) } : { borderTopWidth: 1, borderTopColor: pintado.borda, paddingVertical: espaco(1), paddingLeft: espaco(1.5) + (semFaixa ? 0 : LARGURA_DA_FAIXA_DA_SERIE), paddingRight: espaco(1.5) },
      ]}>
      <View style={estilos.icone}><Icone size={18} color={cores.atencao} aria-hidden /></View>
      <Texto numerico style={estilos.texto} cor={cores.texto}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  icone: { paddingTop: 1, flexShrink: 0 },
  texto: { flex: 1, minWidth: 0, fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
});
