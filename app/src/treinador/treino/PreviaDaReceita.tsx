import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, Receita } from '../../api/tipos';
import { blocosESeries, textoDeBlocosESeries } from '../../dominio/editorDeTreino';
import { seriesDaReceita } from '../../dominio/editorTreino';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { SeriesEmLeitura } from './SeriesEmLeitura';

/**
 * A prévia da receita escolhida na folha "Usar receita" (27/11): nome, descrição (uma vez só), a sequência e a coleção (só
 * quando a receita tem uma). A sequência é a mesma tabela das séries do editor, só leitura (`SeriesEmLeitura`): sem alça
 * nem ⋯; abrir uma linha mostra a prescrição do grupo por extenso. Os uids das séries nascem aqui e não vão ao plano.
 */
export function PreviaDaReceita({ receita: r, config, colecao }: {
  receita: Receita;
  config: Configuracao | null;
  /** Nome da coleção da receita; nulo = sem coleção (ou as coleções não carregaram): a linha some. */
  colecao: string | null;
}) {
  const series = useMemo(() => seriesDaReceita(r.conteudo), [r.conteudo]);
  return (
    <View style={estilos.previa}>
      <View style={estilos.cabeca}>
        <Texto variante="bloco" nivel={3}>{r.nome}</Texto>
        {r.descricao ? <Texto variante="suave">{r.descricao}</Texto> : null}
      </View>
      {series.length ? (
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
