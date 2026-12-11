import { Children, isValidElement, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { colunasSemBuraco } from '../dominio/colunasSemBuraco';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Texto } from './Texto';
import { useFaixaDeLargura } from './useFaixaDeLargura';

interface Props {
  rotulo: string;
  /** `false`: o rótulo fica só no nome acessível (quem usa já mostra o nome ao lado, como a `LinhaDeConfiguracao`). */
  rotuloVisivel?: boolean;
  descricao?: string;
  /**
   * `group` quando a grade é um subgrupo rotulado de um `radiogroup` maior (Escuras e Claras); `null` quando é só uma linha
   * de um grupo maior, sem papel próprio (as duas linhas da cor de ação).
   */
  papel?: 'radiogroup' | 'group' | null;
  /** Largura mínima de cada opção, em px (a opção mais larga escolhida, com o ✓, cabe sem cortar o nome). */
  minimo?: number;
  /** Teto de colunas. */
  maximo?: number;
  /**
   * Um `OpcaoCartao` (ou peça com `flexGrow: 1`, que enche a célula) por filho. Função: recebe as colunas decididas e a largura
   * de cada opção (quem usa deita o cartão quando ele cabe deitado e põe a amostra em cima do nome quando a célula é estreita).
   */
  children: ReactNode | ((colunas: number, larguraDaOpcao: number) => ReactNode);
}

const VAO = espaco(1);

/**
 * Grade de opções sem buraco (regra de 11/12, `dominio/colunasSemBuraco`): pela largura MEDIDA da grade, as colunas são o
 * maior divisor do número de opções que cabe (cada opção com pelo menos `minimo`), então toda linha fica cheia e todas as
 * opções têm a mesma largura; nenhum divisor cabendo, uma por linha. Todas as opções do grupo têm a mesma altura (a da
 * mais alta, medida), também entre linhas. Antes da medida, uma coluna.
 */
export function GradeDeOpcoes({ rotulo, rotuloVisivel = true, descricao, papel = 'radiogroup', minimo = 260, maximo = 2, children }: Props) {
  const { cores, fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const lista = (colunas: number, larguraDaOpcao: number) => Children.toArray(typeof children === 'function' ? children(colunas, larguraDaOpcao) : children);
  const total = lista(1, largura).length;
  const colunas = largura > 0 ? colunasSemBuraco(total, largura, minimo, VAO, maximo) : 1;
  // Como na `Grade`: o `- 1` segura o arredondamento do onLayout na web (a última célula cairia para a linha de baixo).
  const celula = colunas > 1 ? (largura - 1 - VAO * (colunas - 1)) / colunas : undefined;
  const itens = lista(colunas, celula ?? largura);
  // A altura da mais alta vale para todas. Mudou a largura das células, as colunas, o número de opções ou o tamanho do texto: um
  // quadro com as alturas próprias e mede de novo. A última altura de cada célula fica guardada: a célula que não mudou de
  // altura nesse quadro não dispara o onLayout, e a altura dela já é a própria. Numa coluna só a largura medida fica fora da
  // chave: a célula já tem a largura da grade antes da medida chegar ao estado, e a troca da chave sem mudar o layout deixaria
  // a grade sem a altura mínima (nenhum onLayout novo). shortcut: dentro da mesma chave a altura só cresce (a "Personalizada"
  // que ganha o hex, ou a coluna única que alarga, não encolhem de volta); trocar por medida das alturas próprias se incomodar.
  const chave = `${colunas > 1 ? Math.round(largura) : 'cheia'}:${colunas}:${total}:${fatorTexto}`;
  const alturas = useRef<number[]>([]);
  const [maisAlta, setMaisAlta] = useState<{ chave: string; altura: number } | null>(null);
  const alturaMinima = maisAlta?.chave === chave ? maisAlta.altura : undefined;
  const medir = (i: number) => (e: LayoutChangeEvent) => {
    alturas.current[i] = e.nativeEvent.layout.height;
    const altura = Math.max(...alturas.current.slice(0, total).filter((h) => h > 0));
    setMaisAlta((atual) => (atual?.chave === chave && atual.altura === altura ? atual : { chave, altura }));
  };
  return (
    <View style={estilos.grupo}>
      {rotuloVisivel ? <Texto variante="rotulo" cor={cores.texto} aria-hidden={papel !== null}>{rotulo}</Texto> : null}
      {descricao ? <Texto variante="pequeno">{descricao}</Texto> : null}
      <View role={papel ?? undefined} aria-label={papel ? rotulo : undefined} onLayout={aoMedir} style={[colunas > 1 ? estilos.linha : null, { gap: VAO }]}>
        {itens.map((item, i) => (
          <View key={isValidElement(item) && item.key !== null ? item.key : i} onLayout={medir(i)} style={{ width: celula, minHeight: alturaMinima }}>
            {item}
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(0.75) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
});
