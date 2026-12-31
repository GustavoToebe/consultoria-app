import { StyleSheet, View } from 'react-native';

import type { EstiloDoElo, HistoricoDeTemporadas, TemporadaDoHistorico } from '../../api/gamificacaoTipos';
import { nomeDaPatente, numerosDaTemporada, periodoDaTemporada, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Grade } from '../../ui/Grade';
import { Patente } from '../../ui/Patente';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const colunas = (largura: number) => (largura >= 1240 ? 3 : largura >= 760 ? 2 : 1);

/** O XP da Pré-temporada é de outra regra: o texto avisa, para ninguém comparar com o das outras. */
const numeros = (t: TemporadaDoHistorico) => [
  t.inicio ? textoDoXp(t.xp) : `${textoDoXp(t.xp)} pela regra antiga`,
  ...numerosDaTemporada(t).slice(1).map((n) => `${n.valor} ${n.rotulo.toLowerCase()}`),
].join(' · ');

/** "Temporadas" na ficha: o melhor elo e uma linha por temporada que passou, da mais nova para a mais antiga, já com os números. */
export function TemporadasDoAluno({ historico: { melhor, itens }, atual, estilo }: { historico: HistoricoDeTemporadas; atual: number; estilo?: EstiloDoElo }) {
  const { cores } = useTema();
  return (
    <View style={estilos.bloco}>
      <View style={estilos.topo}>
        <Texto variante="rotulo">Temporadas anteriores</Texto>
        {melhor && itens.length ? (
          <Texto variante="pequeno">{`Melhor elo: ${nomeDaPatente(melhor.rank)}, ${melhor.codigo === atual ? 'na atual' : melhor.nome}`}</Texto>
        ) : null}
      </View>
      {itens.length ? (
        <View role="list" aria-label="Temporadas anteriores">
          <Grade colunas={colunas} ultimaLinha="esticar">
            {itens.map((t) => (
              <View key={t.codigo} testID={`temporada-${t.codigo}`} role="listitem" style={[estilos.temporada, { backgroundColor: cores.superficie2 }]}>
                <Patente patente={t.rank} estilo={estilo} tamanho={44} />
                <View style={estilos.textos}>
                  <View style={estilos.topo}>
                    <Texto style={estilos.forte}>{nomeDaPatente(t.rank)}</Texto>
                    {t.encerrada ? null : <Selo texto="Fechando" />}
                  </View>
                  <Texto variante="pequeno" numerico>{`${t.nome} · ${periodoDaTemporada(t)}`}</Texto>
                  <Texto variante="pequeno" numerico cor={cores.texto}>{numeros(t)}</Texto>
                </View>
              </View>
            ))}
          </Grade>
        </View>
      ) : <Texto variante="suave">Nenhuma ainda. O elo final aparece aqui quando a temporada termina.</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2) },
  temporada: { flexDirection: 'row', alignItems: 'flex-start', flexGrow: 1, gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
});
