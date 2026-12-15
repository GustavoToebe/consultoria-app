import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { arranjoDaMarca, VAO_DA_PREVIA, type ArranjoDaMarca, type ColunasDaMarca } from '../../dominio/arranjoDaMarca';
import { CartoesDoFormulario, type CartaoDoFormulario } from './CartoesDoFormulario';

/**
 * `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo de `plano/TelaDoEditor`).
 * `topo`: cabendo na janela, gruda a `espaco(2)` do topo; mais alta que ela (15/12), o topo fica negativo e a prévia rola com a
 * página até a base dela aparecer e só então gruda: acompanha o formulário comprido sem esconder nada dela nem cobrir nada.
 */
const grudada = (topo: number) => (Platform.OS === 'web' ? { position: 'sticky', top: topo, zIndex: 1 } : {}) as unknown as ViewStyle;

interface Props {
  /** As colunas da tela larga (`colunasDaMarca` ou `colunasDoContato`), pela largura medida e a altura da janela. */
  colunas: (largura: number, alturaDaJanela: number) => ColunasDaMarca;
  /** Os cartões do formulário, na ordem de leitura. */
  cartoes: readonly CartaoDoFormulario[];
  /** O que vem depois dos cartões e da prévia empilhada: o erro geral e o rodapé de salvar. */
  fim: ReactNode;
  /** O conteúdo da prévia (o `Cartao` é daqui), sabendo onde ela está e, ao lado, as medidas da coluna dela. */
  previa: (arranjo: ArranjoDaMarca, colunas: ColunasDaMarca | null) => ReactNode;
  /**
   * Ao lado (09/12, Marca): a coluna do formulário e o cartão da prévia crescem até a base da linha (a prévia estica o desenho
   * dos celulares, `PreviaDaMarca`) e a prévia deixa de grudar ao rolar. Dentro do formulário os cartões ficam com o vão de
   * sempre e a diferença no fim da coluna (15/12). Sem isto (Contato), a prévia tem a altura do conteúdo e acompanha a rolagem
   * (`grudada`); o formulário tem a altura dos cartões.
   */
  esticar?: boolean;
}

/**
 * Formulário com prévia ao vivo das telas da consultoria (Marca e Contato, 28/11; colunas de 08/12). Pela largura MEDIDA da
 * área (`arranjoDaMarca`, a partir de 1308: o formulário, o vão e a prévia mínima): `larga`, a prévia numa coluna à direita
 * com a largura do que ela mostra (os celulares do tamanho em que cabem na janela; nunca um cartão largo com o desenho
 * boiando no meio) e o formulário no resto, com os cartões em uma ou duas colunas (`CartoesDoFormulario`); `empilhado`, a
 * prévia embaixo dos cartões, antes do salvar. O cartão da prévia tem a altura do conteúdo e acompanha a rolagem (gruda no
 * topo quando cabe na janela; mais alto que ela, gruda quando a base dele aparece). Sem medida, nenhuma prévia (não pisca). Os cartões moram sempre no
 * mesmo invólucro: trocar de arranjo ou de número de colunas não os remonta nem perde o foco.
 */
export function ComPrevia({ colunas: regra, cartoes, fim, previa, esticar = false }: Props) {
  const { height: alturaDaJanela } = useWindowDimensions();
  // Largura medida num contêiner que é sempre 100% e não muda com o arranjo; altura do cartão da prévia para saber se gruda.
  const [larguraDaTela, setLarguraDaTela] = useState<number | null>(null);
  const [alturaDaPrevia, setAlturaDaPrevia] = useState(0);
  const arranjo = arranjoDaMarca(larguraDaTela);
  const larga = arranjo === 'larga';
  const colunas = larga && larguraDaTela ? regra(larguraDaTela, alturaDaJanela) : null;
  const topoGrudado = Math.min(espaco(2), alturaDaJanela - alturaDaPrevia - espaco(2));
  return (
    // `colunasLivres` (15/12): o formulário e a prévia podem acabar em alturas diferentes (a diferença fica no fim do mais curto).
    <View style={larga ? estilos.lado : estilos.empilhado} onLayout={(e) => setLarguraDaTela(e.nativeEvent.layout.width)} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      <View testID="coluna-do-formulario" style={colunas ? [estilos.colunaDoFormulario, esticar ? estilos.esticada : null, { width: colunas.formulario }] : estilos.empilhado}>
        <CartoesDoFormulario colunas={colunas?.colunasDoFormulario ?? 1} vao={espaco(2)} cartoes={cartoes} />
        {arranjo === 'empilhado' ? <Cartao>{previa(arranjo, null)}</Cartao> : null}
        {fim}
      </View>
      {/* A coluna estica até a altura da linha (o `sticky` precisa de onde andar); o cartão gruda no topo ao rolar. */}
      {colunas ? (
        <View style={[estilos.colunaDaPrevia, { width: colunas.previa }]}>
          <View testID="coluna-da-previa" style={esticar ? estilos.cresce : grudada(topoGrudado)} onLayout={(e) => setAlturaDaPrevia(e.nativeEvent.layout.height)}>
            <Cartao style={esticar ? estilos.cresce : null}>{previa('larga', colunas)}</Cartao>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O mesmo vão que o `Tela` dá entre os blocos.
  empilhado: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DA_PREVIA },
  colunaDoFormulario: { flexShrink: 0, gap: espaco(2), alignSelf: 'flex-start' },
  esticada: { alignSelf: 'stretch' },
  cresce: { flexGrow: 1 },
  colunaDaPrevia: { flexShrink: 0 },
});
