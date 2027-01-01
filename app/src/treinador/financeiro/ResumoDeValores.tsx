import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { centavosParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { Texto } from '../../ui/Texto';

export interface ParteDoResumo {
  rotulo: string;
  /** Nulo = sem dado: "—", nunca zero. */
  valorCentavos: number | null;
  tom?: 'sucesso' | 'atencao' | 'perigo';
  detalhe?: string;
}

/** Em três colunas de celular, o "R$" não cabe nos valores grandes. */
export const semMoeda = (texto: string) => texto.replace(/R\$\s?/, '');

/** Os totais do Extrato, do A pagar e do Resultado: três cartões no PC; no celular, uma linha só, para a lista aparecer logo. */
export function ResumoDeValores({ partes }: { partes: readonly ParteDoResumo[] }) {
  const { cores } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  if (celular) {
    return (
      <View style={[estilos.linha, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        {partes.map((p) => (
          <View key={p.rotulo} style={estilos.parte}>
            <Texto variante="pequeno" style={estilos.centro}>{p.rotulo}</Texto>
            <Texto variante="rotulo" numerico cor={p.valorCentavos && p.tom ? cores[p.tom] : cores.texto} style={estilos.centro}>{semMoeda(centavosParaTela(p.valorCentavos))}</Texto>
            {p.detalhe ? <Texto variante="pequeno" style={estilos.centro}>{semMoeda(p.detalhe)}</Texto> : null}
          </View>
        ))}
      </View>
    );
  }
  return (
    <GradeDeIndicadores minimo={200}>
      {partes.map((p) => (
        <CartaoDeIndicador key={p.rotulo} rotulo={p.rotulo} valor={centavosParaTela(p.valorCentavos)} tom={p.tom} detalhe={p.detalhe}
          estado={p.valorCentavos === null ? 'indisponivel' : p.valorCentavos === 0 ? 'zero' : 'valor'} />
      ))}
    </GradeDeIndicadores>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5) },
  parte: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: espaco(0.5) },
  centro: { textAlign: 'center' },
});
