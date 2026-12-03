import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { textoCurtoDoDescanso } from '../../dominio/camposDaSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { coresDaEdicao } from '../../ui/selecao';
import { Texto } from '../../ui/Texto';
import { previaDaSerie } from './opcoesDoEditor';

/**
 * "PRÉVIA PARA O ALUNO" da coluna da direita do Simples: a primeira série do exercício escolhido no cartão que o aluno vê
 * (nome, "Série 1 de N" com a meta da `previaDaSerie`, as caixas de carga e repetições e o ✓), só para ver: nada aqui
 * recebe toque. Sem − e + na carga (o aluno também não tem, AGENTS 01/12). A observação vai entre aspas e o descanso,
 * fora do cartão, como no treino do aluno.
 * shortcut: a prévia só existe a partir de 1440 px (coluna da direita); abaixo, o "Ver como o aluno" do editor cobre.
 */
export function PreviaDoExercicioSimples({ exercicio: e, config }: { exercicio: ExercicioPlano | null; config: Configuracao }) {
  const { cores } = useTema();
  if (!e) return null;
  const nome = e.nome.trim() || 'Exercício sem nome';
  const cardio = e.modalidade === 'CARDIO';
  const semCarga = e.unidade === 'nenhuma';
  const total = e.series.length;
  const meta = total ? previaDaSerie(e.series, 0, config, semCarga).meta : null;
  const descanso = e.series[0]?.descansoSegundos;
  const edicao = coresDaEdicao(cores);
  const caixa = (texto: string) => (
    <View style={[estilos.caixa, { borderColor: cores.bordaCampo, backgroundColor: cores.campo }]}>
      <Texto variante="suave" numerico>{texto}</Texto>
    </View>
  );
  return (
    <View style={estilos.raiz}>
      <Texto variante="secao" nivel={3}>Prévia para o aluno</Texto>
      <View role="group" aria-label={`Prévia para o aluno: ${nome}`} testID="previa-do-simples"
        style={[estilos.cartao, { borderColor: edicao.borda, backgroundColor: cores.superficie }]}>
        <Texto style={estilos.nome} numberOfLines={2}>{nome}</Texto>
        {total ? (
          <View style={estilos.cabecalho}>
            <Texto variante="suave" numerico>{cardio ? `Bloco 1 de ${total}` : `Série 1 de ${total}`}</Texto>
            {meta ? <Texto numerico style={estilos.meta} cor={cores.texto}>{meta}</Texto> : null}
          </View>
        ) : <Texto variante="suave">{cardio ? 'Sem prescrição ainda: escolha a duração na linha.' : 'Sem séries ainda: escolha as séries na linha.'}</Texto>}
        {total && !cardio ? (
          <View style={estilos.campos} aria-hidden importantForAccessibility="no-hide-descendants">
            {semCarga ? null : caixa('— kg')}
            {caixa('— reps')}
            <View style={[estilos.marcar, { borderColor: cores.bordaCampo }]}>
              <Check size={18} color={cores.textoSuave} strokeWidth={2.25} />
            </View>
          </View>
        ) : null}
        {e.observacao?.trim() ? <Texto variante="suave">{`“${e.observacao.trim()}”`}</Texto> : null}
      </View>
      {total && descanso != null && descanso > 0 ? (
        <Texto variante="pequeno" numerico>{`Descanso de ${textoCurtoDoDescanso(descanso)} depois da série`}</Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(1) },
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1) },
  nome: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22 },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1.5), rowGap: 2 },
  meta: { flexShrink: 1, textAlign: 'right' },
  campos: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  caixa: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  marcar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
