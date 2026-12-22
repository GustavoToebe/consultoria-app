import { StyleSheet, View } from 'react-native';

import type { SaldoDoAgente } from '../../api/tipos';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { creditosParaTela } from '../../dominio/agente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { Texto } from '../../ui/Texto';

/** Quanto resta dos créditos do assistente: o anel (verde, âmbar com 25% ou menos, vermelho sem nada) e o mesmo em texto. */
export function AnelDeCreditosIa({ saldo }: { saldo: SaldoDoAgente }) {
  const { cores } = useTema();
  const c = creditosParaTela(saldo, hojeEmBrasilia());
  return (
    <View testID="creditos-do-agente" style={estilos.linha}>
      <AnelProgresso proporcao={c.proporcao} rotulo={`Créditos do assistente: ${c.resumo}`} tamanho={32} espessura={4} cor={cores[c.tom]} />
      <View style={estilos.textos}>
        <Texto variante="suave" cor={cores.texto} style={estilos.resumo}>{c.resumo}</Texto>
        <Texto variante="pequeno">{c.detalhe}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  textos: { flex: 1, minWidth: 0 },
  resumo: { fontFamily: fontes.semi },
});
