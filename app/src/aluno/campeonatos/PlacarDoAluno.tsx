import { Medal, Play } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CategoriaDaMedalha, ColocadoNoDesafio, Desafio } from '../../api/comunidadeTipos';
import { CATEGORIAS, partesDaMarca, placarDaCategoria } from '../../dominio/campeonatoDeMarca';
import { resultadoNoPlacar } from '../../dominio/desafios';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { IconeBotao } from '../../ui/IconeBotao';
import { SubtituloDeDados } from '../../ui/ListaDeDados';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

const ORDEM: readonly CategoriaDaMedalha[] = ['GERAL', 'FEMININO', 'MASCULINO'];

/** Por que o placar de quem participa está vazio. */
function textoDoVazio(d: Desafio): string {
  if (d.situacao === 'AGENDADO') return 'O placar abre quando o campeonato começar.';
  if (d.marca?.placarEscondido && d.situacao !== 'ENCERRADO') return 'As marcas aparecem para todos junto com o resultado.';
  return d.situacao === 'ENCERRADO' ? 'Nenhuma marca foi validada.' : 'Ninguém no placar ainda. Só entra marca validada.';
}

/**
 * Colocação, nome e resultado; a linha de quem está olhando é dita em texto, não só em destaque. Na Marca, a medida que classifica vem
 * em cima da outra e o vídeo só tem botão quando a pessoa escolheu mostrar.
 */
export function PlacarDoAluno({ desafio, aoVerVideo }: { desafio: Desafio; aoVerVideo: (l: ColocadoNoDesafio) => void }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [categoria, setCategoria] = useState<CategoriaDaMedalha>('GERAL');
  const { limite, mostrarMais } = useMostrarMais(categoria);
  const { marca, placar, situacao } = desafio;
  const linhas = placarDaCategoria(placar, categoria);
  return (
    <View style={estilos.blocos}>
      <SubtituloDeDados>{situacao === 'ENCERRADO' ? 'Resultado' : 'Placar'}</SubtituloDeDados>
      {marca?.separaPorSexo && placar.length ? (
        <Escolha<CategoriaDaMedalha> descricao="Classificação" valor={categoria} aoMudar={setCategoria} opcoes={ORDEM.map((valor) => ({ valor, rotulo: CATEGORIAS[valor] }))} />
      ) : null}
      {linhas.length ? null : <Texto variante="suave">{placar.length ? 'Ninguém nesta categoria.' : textoDoVazio(desafio)}</Texto>}
      <View role="list">
        {linhas.slice(0, limite).map((l, i) => {
          const nome = l.voce ? `${l.nome} (você)` : l.nome;
          const { valor, detalhe } = marca && l.repeticoes != null ? partesDaMarca(l.cargaKg ?? 0, l.repeticoes, marca.criterio, unidade)
            : { valor: resultadoNoPlacar(l, marca, unidade), detalhe: null };
          return (
            <View key={i} role="listitem" style={[estilos.linha, { borderBottomColor: cores.divisor }, l.voce ? { backgroundColor: cores.superficie2 } : null]}>
              <View accessible accessibilityLabel={`${l.posicao}º lugar, ${nome}, ${valor}${detalhe ? `, ${detalhe}` : ''}`} style={estilos.dados}>
                <View style={estilos.posicao}>
                  <Texto numerico variante={l.voce ? 'bloco' : 'corpo'}>{`${l.posicao}º`}</Texto>
                  {marca && situacao === 'ENCERRADO' && l.posicao <= 3 ? <Medal size={16} color={cores.conquista} aria-hidden /> : null}
                </View>
                <Texto variante={l.voce ? 'bloco' : 'corpo'} style={estilos.nome}>{nome}</Texto>
                <View style={estilos.resultado}>
                  <Texto variante={marca ? 'bloco' : 'suave'} numerico>{valor}</Texto>
                  {detalhe ? <Texto variante="pequeno" numerico>{detalhe}</Texto> : null}
                </View>
              </View>
              {l.videoTentativaId ? <IconeBotao Icone={Play} rotulo={`Ver vídeo de ${nome}`} dica="Ver vídeo" compacto moldura aoTocar={() => aoVerVideo(l)} /> : null}
            </View>
          );
        })}
      </View>
      <MostrarMais limite={limite} total={linhas.length} aoMostrarMais={mostrarMais} />
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: espaco(6), paddingHorizontal: espaco(1), borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: RAIO_CONTROLE },
  dados: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.75) },
  posicao: { minWidth: espaco(5), flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  nome: { flex: 1, minWidth: 0 },
  resultado: { alignItems: 'flex-end' },
});
