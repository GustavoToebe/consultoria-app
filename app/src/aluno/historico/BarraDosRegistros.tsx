import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { VISOES, type VisaoRegistros } from '../../treinador/CartaoRegistros';
import { Abas } from '../../ui/Abas';
import { Texto } from '../../ui/Texto';

/**
 * A barra dos Registros e cargas do aluno (04/12): as abas "Por divisão" e "Por dia", o período e o "Filtros" numa faixa só
 * (antes eram três camadas e uma frase). O período sai da faixa do título para cá, com o mesmo nome lido ("Período: …").
 * Quebra só quando não cabe: no celular, as abas numa linha e o período com o "Filtros" na de baixo.
 */
export function BarraDosRegistros({ visao, aoMudar, periodo, filtros }: {
  visao: VisaoRegistros; aoMudar: (v: VisaoRegistros) => void; periodo: string;
  /** A `BarraDeFiltros` do período (`arranjo="linhaUnica"`, com este período no `antes`); sem opções, só o período. */
  filtros: (pilula: ReactElement) => ReactElement | null;
}) {
  const pilula = <PilulaDoPeriodo texto={periodo} />;
  return (
    <View style={estilos.barra}>
      <View style={estilos.abas}><Abas abas={VISOES} ativa={visao} aoMudar={aoMudar} /></View>
      <View style={estilos.resto}>{filtros(pilula) ?? pilula}</View>
    </View>
  );
}

/**
 * A pílula do período, como a da faixa do `Cartao` (`periodo`), sem o calendário: o texto já diz que é período, e os 20 px
 * fazem a pílula e o "Filtros" caberem na mesma linha em 390.
 */
function PilulaDoPeriodo({ texto }: { texto: string }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.pilula, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]} accessibilityLabel={`Período: ${texto}`}>
      <Texto numerico variante="pequeno" cor={cores.texto} style={estilos.textoDaPilula}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(2), rowGap: espaco(1.5) },
  // As abas rolam por dentro: precisam de uma largura de partida para não sumir na linha que quebra.
  abas: { flexGrow: 1, flexBasis: 180, minWidth: 180 },
  resto: { flexShrink: 1, maxWidth: '100%', justifyContent: 'center', minHeight: 46 },
  pilula: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: espaco(1.25), maxWidth: '100%' },
  textoDaPilula: { fontFamily: fontes.semi, flexShrink: 1 },
});
