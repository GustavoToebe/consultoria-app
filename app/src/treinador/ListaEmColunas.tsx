import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { quantasColunasNaLista } from '../dominio/listaEmColunas';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { ListaDeLinhas } from '../ui/LinhaDaLista';
import { useFaixaDeLargura } from '../ui/useFaixaDeLargura';

/** Mínimo por coluna da linha da Biblioteca (nome, metadados e uma ação). */
export const MINIMO_DA_COLUNA = 560;
/** Mínimo por coluna da linha do modelo do Planejamento ("Aplicar ao aluno", "Editar" e ⋯ ao lado do nome). */
export const MINIMO_DA_COLUNA_COM_ACOES = 720;
const VAO = espaco(3);

/**
 * `ListaDeLinhas` que ganha colunas na tela larga (revisão de 24/11, 4.10): mede a si mesma e, quando cabem duas ou três
 * colunas de pelo menos `minimo` px, põe as linhas lado a lado em fileiras (lidas da esquerda para a direita, a mesma ordem
 * do Tab). Sem faixa vazia (09/12): com as linhas divididas de cima para baixo, a coluna com um item a menos acabava uma
 * linha antes da base; em fileiras só a última fica incompleta, à direita. Cada fileira é uma `View` própria (o `Grade`
 * quebra numa só e a última fileira incompleta viraria coluna curta) e, com `divisorias`, cada célula traz o fio `divisor`
 * em cima a partir da segunda fileira, como a divisória entre as linhas da lista. Em 1280 e no celular, uma coluna só.
 */
export function ListaEmColunas({ children, divisorias, minimo = MINIMO_DA_COLUNA, esticarUltima }: {
  children: ReactNode; divisorias?: boolean; minimo?: number;
  /** A última fileira incompleta divide a largura toda entre os seus itens (sem a vaga vazia à direita). */
  esticarUltima?: boolean;
}) {
  const { cores } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const colunas = quantasColunasNaLista(largura, minimo, VAO);
  const linhas = Children.toArray(children);
  if (colunas === 1) return <View onLayout={aoMedir}><ListaDeLinhas divisorias={divisorias}>{linhas}</ListaDeLinhas></View>;
  // A largura da coluna sai das colunas que cabem, não das que têm item: com poucos itens a vaga fica vazia à direita.
  const larguraDaColuna = (largura - VAO * (colunas - 1)) / colunas;
  const fileiras = Array.from({ length: Math.ceil(linhas.length / colunas) }, (_, i) => linhas.slice(i * colunas, (i + 1) * colunas));
  return (
    <View onLayout={aoMedir} style={divisorias ? undefined : estilos.fileiras}>
      {fileiras.map((fileira, i) => (
        <View key={i} style={estilos.fileira}>
          {fileira.map((linha, j) => (
            <View key={isValidElement(linha) && linha.key !== null ? linha.key : j}
              style={[{ width: esticarUltima && fileira.length < colunas ? (largura - VAO * (fileira.length - 1)) / fileira.length : larguraDaColuna }, divisorias && i > 0 ? [estilos.fio, { borderTopColor: cores.divisor }] : null]}>
              <ListaDeLinhas divisorias={divisorias}>{linha}</ListaDeLinhas>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Sem divisórias as linhas são caixas: o mesmo vão da `ListaDeLinhas` entre as fileiras.
  fileiras: { gap: espaco(2) },
  fileira: { flexDirection: 'row', gap: VAO },
  fio: { borderTopWidth: 1 },
});
