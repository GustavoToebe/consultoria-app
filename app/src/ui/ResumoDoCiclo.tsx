import { StyleSheet, View } from 'react-native';

import { ROTULO_DA_FASE } from '../dominio/cicloMenstrual';
import { dataCurta } from '../dominio/formatos';
import { textoDasContagens, type ResumoDoCiclo as Resumo } from '../dominio/resumoDoCiclo';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { corDaFase } from './FaixaDoCiclo';
import { Texto } from './Texto';

const VOZ = {
  ALUNA: { poucos: 'Registre mais ciclos para ver.', marcados: 'O que você mais marcou' },
  TREINADOR: { poucos: 'Ainda sem ciclos suficientes para o resumo.', marcados: 'O que ela mais marcou' },
};

const emDias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** "Últimos 3 ciclos", para o alto do cartão ou da seção; nulo quando não há ciclo contado. */
export const ciclosDoResumo = (resumo: Resumo) => (resumo.tipo === 'RESUMO' && resumo.ciclos.length ? `Últimos ${resumo.ciclos.length} ciclos` : null);

/**
 * O resumo do ciclo (`dominio/resumoDoCiclo`), o mesmo desenho para a aluna e para o treinador: as duas durações, uma barra por ciclo
 * (a parte cheia é a menstruação) e o que mais foi marcado. Só contagem; nada é comparado nem interpretado.
 */
export function ResumoDoCiclo({ resumo, voz }: { resumo: Resumo; voz: keyof typeof VOZ }) {
  const { cores } = useTema();
  const textos = VOZ[voz];
  if (resumo.tipo === 'POUCOS_CICLOS') return <Texto variante="suave">{textos.poucos}</Texto>;
  const { ciclo, menstruacao, ciclos, grupos } = resumo;
  const maior = Math.max(...ciclos.map((c) => c.dias));
  const numeros = ciclo ? [
    { rotulo: 'Ciclo', valor: emDias(ciclo.media), nota: ciclo.menor === ciclo.maior ? `em ${ciclos.length} ciclos` : `de ${ciclo.menor} a ${ciclo.maior}` },
    { rotulo: 'Menstruação', valor: menstruacao == null ? '—' : emDias(menstruacao), nota: menstruacao == null ? 'sem data de fim' : 'em média' },
  ] : [];
  return (
    <View testID="resumo-do-ciclo" style={estilos.resumo}>
      {numeros.length ? (
        <View style={estilos.numeros}>
          {numeros.map((n) => (
            <View key={n.rotulo} style={[estilos.numero, { backgroundColor: cores.superficie2 }]}>
              <Texto variante="rotulo">{n.rotulo}</Texto>
              <Texto variante="bloco" numerico>{n.valor}</Texto>
              <Texto variante="pequeno" numerico>{n.nota}</Texto>
            </View>
          ))}
        </View>
      ) : null}
      {ciclos.length ? (
        <View style={estilos.barras}>
          {ciclos.map((c) => (
            <View key={c.inicio} accessible accessibilityRole="image" style={estilos.linha}
              accessibilityLabel={`Ciclo iniciado em ${dataCurta(c.inicio)}: ${emDias(c.dias)}${c.menstruacao ? `, menstruação de ${emDias(c.menstruacao)}` : ''}`}>
              <Texto variante="suave" numerico style={estilos.data}>{dataCurta(c.inicio)}</Texto>
              <View style={estilos.trilho}>
                <View style={[estilos.barra, { width: `${(c.dias / maior) * 100}%`, backgroundColor: cores.superficie3 }]}>
                  <View style={[estilos.barra, { width: `${((c.menstruacao ?? 0) / c.dias) * 100}%`, backgroundColor: cores.fase1 }]} />
                </View>
              </View>
              <Texto numerico style={estilos.dias}>{c.dias}</Texto>
            </View>
          ))}
        </View>
      ) : null}
      <View style={estilos.grupos}>
        <Texto variante="subtitulo" nivel={3}>{textos.marcados}</Texto>
        {/* O vazio diz o recorte: o que ela marcou no ciclo aberto não está aqui. */}
        {grupos.length === 0 ? <Texto variante="suave">{ciclos.length ? 'Nenhum sintoma registrado nesses ciclos.' : 'Nenhum sintoma registrado neste momento.'}</Texto> : grupos.map((g) => (
          <View key={g.fase ?? 'todos'} style={estilos.grupo}>
            {g.fase ? (
              <View style={estilos.fase}>
                {g.fase === 'SEM_FASE' ? null : <View style={[estilos.bolinha, { backgroundColor: corDaFase(cores, g.fase) }]} />}
                <Texto>{g.fase === 'SEM_FASE' ? 'Sem fase' : ROTULO_DA_FASE[g.fase]}</Texto>
              </View>
            ) : null}
            <Texto variante="suave" numerico style={estilos.contagens}>{textoDasContagens(g.contagens)}</Texto>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  resumo: { gap: espaco(2) },
  numeros: { flexDirection: 'row', gap: espaco(1) },
  numero: { flex: 1, minWidth: 0, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: 2 },
  barras: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  data: { width: 48, flexShrink: 0 },
  trilho: { flex: 1, minWidth: 0 },
  barra: { height: 10, borderRadius: 5 },
  dias: { minWidth: 28, textAlign: 'right' },
  grupos: { gap: espaco(1) },
  grupo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(1) },
  fase: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  bolinha: { width: 8, height: 8, borderRadius: 4 },
  contagens: { flexShrink: 1 },
});
