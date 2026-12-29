import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, MedidaDeCardio, Receita } from '../../api/tipos';
import { resumoDaLista } from '../../dominio/cardio';
import { blocosESeries, textoDeBlocosESeries } from '../../dominio/editorDeTreino';
import { seriesDaReceita } from '../../dominio/editorTreino';
import { avisoDasMedidasDeFora, blocosDaReceita } from '../../dominio/receitasDeCardio';
import { espaco } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { BlocosEmLeitura } from './BlocosEmLeitura';
import { SeriesEmLeitura } from './SeriesEmLeitura';

/**
 * A prévia da receita escolhida na folha "Usar receita" (27/11): nome, descrição (uma vez só), a sequência e a coleção (só
 * quando a receita tem uma). A sequência é a mesma tabela das séries do editor, só leitura (`SeriesEmLeitura`): sem alça
 * nem ⋯; abrir uma linha mostra a prescrição do grupo por extenso. Os uids das séries nascem aqui e não vão ao plano.
 * A de cardio mostra os blocos com o desenho e, antes de aplicar, a medida que o exercício não usa e por isso fica de fora.
 */
export function PreviaDaReceita({ receita: r, config, cardio, colecao }: {
  receita: Receita;
  config: Configuracao | null;
  /** Exercício de cardio: as medidas que ele usa (nulo = todas); ausente = receita de séries. */
  cardio?: { medidas: readonly MedidaDeCardio[] | null };
  /** Nome da coleção da receita; nulo = sem coleção (ou as coleções não carregaram): a linha some. */
  colecao: string | null;
}) {
  const series = useMemo(() => seriesDaReceita(r.conteudo), [r.conteudo]);
  const blocos = cardio ? blocosDaReceita(r.conteudo) : [];
  const deFora = cardio ? avisoDasMedidasDeFora(blocos, cardio.medidas) : null;
  return (
    <View style={estilos.previa}>
      <View style={estilos.cabeca}>
        <Texto variante="bloco" nivel={3}>{r.nome}</Texto>
        {r.descricao ? <Texto variante="suave">{r.descricao}</Texto> : null}
      </View>
      {deFora ? <Alerta tom="atencao" texto={deFora} /> : null}
      {cardio ? (
        <View style={estilos.sequencia}>
          <BlocosEmLeitura blocos={blocos} />
          {blocos.length > 1 ? <Texto variante="pequeno" numerico>{`Esta receita: ${resumoDaLista(blocos)}`}</Texto> : null}
        </View>
      ) : series.length ? (
        <View style={estilos.sequencia}>
          <Texto variante="secao">Sequência</Texto>
          <SeriesEmLeitura series={series} config={config} />
          <Texto variante="pequeno" numerico>{`Esta receita: ${textoDeBlocosESeries(blocosESeries(series))}`}</Texto>
        </View>
      ) : <Texto variante="suave">Esta receita não tem séries.</Texto>}
      {colecao ? <Texto variante="pequeno">{`Coleção: ${colecao}`}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(2) },
  cabeca: { gap: espaco(0.5) },
  sequencia: { gap: espaco(1) },
});
