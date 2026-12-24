import { Medal } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CategoriaDaMedalha, Desafio } from '../../api/comunidadeTipos';
import { CATEGORIAS, placarDaCategoria } from '../../dominio/campeonatoDeMarca';
import { resultadoNoPlacar } from '../../dominio/desafios';
import { plural } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { SubtituloDeDados } from '../../ui/ListaDeDados';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

const ORDEM: readonly CategoriaDaMedalha[] = ['GERAL', 'FEMININO', 'MASCULINO'];

/** O placar visto pela equipe; com o campeonato encerrado, é o resultado e as três primeiras colocações formam o pódio. */
export function PlacarDoCampeonato({ desafio: d }: { desafio: Desafio }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [categoria, setCategoria] = useState<CategoriaDaMedalha>('GERAL');
  const { limite, mostrarMais } = useMostrarMais(`${d.id}:${categoria}`);
  const encerrado = d.situacao === 'ENCERRADO';
  const separa = !!d.marca?.separaPorSexo;
  const linhas = placarDaCategoria(d.placar, separa ? categoria : 'GERAL');
  const semSexo = separa && d.semSexo
    ? `${plural(d.semSexo, 'participante sem sexo no cadastro aparece', 'participantes sem sexo no cadastro aparecem')} só no geral.` : null;
  return (
    <View style={estilos.blocos}>
      <SubtituloDeDados>{encerrado ? 'Resultado' : 'Placar'}</SubtituloDeDados>
      {separa && d.placar.length ? (
        <Escolha<CategoriaDaMedalha> descricao="Classificação" valor={categoria} aoMudar={setCategoria}
          opcoes={ORDEM.map((valor) => ({ valor, rotulo: CATEGORIAS[valor] }))} />
      ) : null}
      {semSexo ? encerrado ? <Texto variante="suave">{semSexo}</Texto> : <Alerta tom="atencao" texto={`${semSexo} Complete o cadastro para a classificação separada.`} /> : null}
      {linhas.length ? (
        <View role="list">
          {linhas.slice(0, limite).map((l, i) => {
            const podio = encerrado && l.posicao <= 3;
            const resultado = resultadoNoPlacar(l, d.marca, unidade);
            return (
              <View key={i} role="listitem" accessibilityLabel={`${l.posicao}º lugar, ${l.nome}, ${resultado}`}
                style={[estilos.linha, { borderBottomColor: cores.divisor }]}>
                <View style={estilos.posicao}>
                  {podio ? <Medal size={18} color={cores.texto} strokeWidth={2.25} aria-hidden /> : null}
                  <Texto numerico variante={podio ? 'bloco' : 'corpo'}>{`${l.posicao}º`}</Texto>
                </View>
                <Texto variante={podio ? 'bloco' : 'corpo'} style={estilos.nome}>{l.nome}</Texto>
                <Texto variante={podio ? 'corpo' : 'suave'} numerico style={estilos.resultado}>{resultado}</Texto>
              </View>
            );
          })}
        </View>
      ) : (
        <Texto variante="suave">
          {categoria !== 'GERAL' && d.placar.length ? 'Ninguém nesta categoria.'
            : d.marca ? encerrado ? 'Nenhuma tentativa foi validada.' : 'Ninguém com tentativa validada ainda.' : 'Ninguém entrou ainda.'}
        </Texto>
      )}
      <MostrarMais limite={limite} total={linhas.length} aoMostrarMais={mostrarMais} />
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: StyleSheet.hairlineWidth },
  posicao: { minWidth: espaco(6), flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(0.5) },
  nome: { flex: 1, minWidth: 0 },
  resultado: { flexShrink: 1, textAlign: 'right' },
});
