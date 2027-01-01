import { StyleSheet, View } from 'react-native';

import type { SerieFeita } from '../../api/tipos';
import { pedidoEFeito } from '../../dominio/pedidoEFeito';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/**
 * O peso por ponto da máquina: o que o treinador pediu ao lado do que o aluno pôs de cada lado (`dominio/pedidoEFeito`). Um quadro
 * por combinação; com mais de um, ou com série fora dele, as séries dele em cima. Sem série que pedia peso por ponto, nada.
 */
export function QuadroPedidoEFeito({ exercicio, series }: { exercicio: string; series: readonly SerieFeita[] }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const quadros = pedidoEFeito(series, unidade);
  const comSeries = quadros.length > 1 || series.some((s) => s.concluida && !s.divisaoPedida?.length);
  if (!quadros.length) return null;
  return <View style={estilos.quadros}>{quadros.map((q) => (
    <View key={q.chave} style={[estilos.quadro, { borderColor: cores.divisor }]}>
      {comSeries ? <Texto variante="pequeno">{q.series}</Texto> : null}
      <View role="table" aria-label={`Peso por ponto de cada lado, pedido e feito: ${exercicio}, ${q.series}`}>
        <View role="row" style={estilos.linha}>
          {q.semFeito ? null : <View role="columnheader" style={estilos.ponto}><Texto variante="pequeno">Cada lado</Texto></View>}
          <View role="columnheader" style={estilos.valor}><Texto variante="pequeno">Pedido</Texto></View>
          <View role="columnheader" style={estilos.valor}><Texto variante="pequeno">Feito</Texto></View>
        </View>
        {q.semFeito ? (
          <View role="row" style={estilos.linha}>
            <View role="cell" style={estilos.valor}>{q.linhas.map((l) => <Texto key={l.ponto} style={estilos.texto}>{`${l.pedido} ${l.ponto.toLocaleLowerCase('pt-BR')}`}</Texto>)}</View>
            <View role="cell" style={estilos.valor}><Texto style={[estilos.texto, estilos.forte]}>{q.semFeito}</Texto></View>
          </View>
        ) : q.linhas.map((l) => (
          <View key={l.ponto} role="row" style={estilos.linha}>
            <View role="cell" style={estilos.ponto}><Texto style={estilos.texto}>{l.ponto}</Texto></View>
            <View role="cell" style={estilos.valor}><Texto style={estilos.texto}>{l.pedido}</Texto></View>
            <View role="cell" style={estilos.valor}>{l.feito.map((t) => <Texto key={t} style={[estilos.texto, estilos.forte]}>{t}</Texto>)}</View>
          </View>
        ))}
      </View>
    </View>
  ))}</View>;
}

const estilos = StyleSheet.create({
  quadros: { gap: espaco(1), marginVertical: espaco(0.5) },
  quadro: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: espaco(0.5) },
  linha: { flexDirection: 'row', gap: espaco(1), paddingVertical: espaco(0.25) },
  ponto: { flex: 1.2, minWidth: 0 },
  valor: { flex: 1, minWidth: 0 },
  texto: { fontSize: 14, lineHeight: 20 },
  forte: { fontFamily: fontes.semi },
});
