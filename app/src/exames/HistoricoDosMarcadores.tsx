import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SerieDoMarcador } from '../api/exames';
import { avisoDaFaixa, pontosDoGrafico, serieTemGrafico, seriesNaOrdem, textoDaFaixa, textoDoResultado, unidadeDaSerie } from '../dominio/exames';
import { dataParaTela } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Divisor } from '../ui/Divisor';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { GraficoLinha } from '../ui/GraficoLinha';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

/**
 * Histórico de um marcador ao longo dos exames: a pessoa escolhe o marcador, vê o gráfico (só com 2 datas numéricas ou mais, linhas
 * retas entre as datas medidas, sem faixa nem cor de "bom ou ruim") e a lista de datas com o valor como o laudo traz. A faixa e o
 * "Fora da faixa no laudo" aparecem só quando o laudo os trouxe.
 */
export function HistoricoDosMarcadores({ series }: { series: readonly SerieDoMarcador[] }) {
  const { cores } = useTema();
  const ordenadas = seriesNaOrdem(series);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const atual = ordenadas.find((s) => s.chave === escolhida) ?? ordenadas[0];
  if (!atual) return null;
  const unidade = unidadeDaSerie(atual);
  const { pontos, semNumero } = pontosDoGrafico(atual);
  const novaParaAntiga = [...atual.pontos].reverse();
  return (
    <View style={estilos.pilha}>
      <EscolhaSuspensa<string> rotulo="Marcador" titulo="Escolha o marcador" valor={atual.chave}
        opcoes={ordenadas.map((s) => ({ valor: s.chave, rotulo: `${s.nome} (${s.pontos.length})` }))} aoMudar={setEscolhida} />
      {serieTemGrafico(atual) ? (
        <GraficoLinha pontos={pontos} unidade={unidade} cor={cores.texto} segmentos="retos" semArea
          descricao={`Evolução de ${atual.nome} nos exames, com ${pontos.length} datas`}
          textoDaDica={(p) => [p.rotulo, `${p.valor}${unidade ? ` ${unidade}` : ''}`]} />
      ) : (
        <Texto variante="suave">O gráfico aparece com duas datas ou mais que tenham um valor numérico.</Texto>
      )}
      {semNumero > 0 ? <Texto variante="pequeno">{`${semNumero} ${semNumero === 1 ? 'data fica' : 'datas ficam'} só na lista: o valor do laudo não é um número.`}</Texto> : null}
      <View role="list" aria-label={`Datas de ${atual.nome}`}>
        {novaParaAntiga.map((p, i) => (
          <View key={p.exameId} role="listitem">
            {i > 0 ? <Divisor /> : null}
            <View style={estilos.linha}>
              <View style={estilos.texto}>
                <Texto variante="corpo">{dataParaTela(p.dataColeta)}</Texto>
                {textoDaFaixa(p) ? <Texto variante="pequeno">{textoDaFaixa(p)}</Texto> : null}
              </View>
              <View style={estilos.valor}>
                <Texto variante="subtitulo" numerico>{textoDoResultado(p)}</Texto>
                {avisoDaFaixa(p) ? <Selo texto={avisoDaFaixa(p) as string} tipo="atencao" /> : null}
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  linha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco(2), paddingVertical: espaco(1) },
  texto: { flexShrink: 1, gap: espaco(0.25) },
  valor: { alignItems: 'flex-end', gap: espaco(0.5) },
});
