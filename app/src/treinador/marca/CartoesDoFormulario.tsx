import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDaAlvenaria } from '../../dominio/alvenaria';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

export interface CartaoDoFormulario {
  chave: string;
  /** Altura estimada (decide a coluna antes de qualquer medida, sempre a mesma: o cartão não troca de coluna depois). */
  peso: number;
  conteudo: ReactNode;
  /** O cartão tem um balão aberto que passa da borda dele: a caixa sobe de camada (cada `View` da web empilha à parte). */
  porCima?: boolean;
}

/**
 * Os cartões do formulário das telas da consultoria (Marca e Contato) em colunas (08/12): cada cartão vai para a coluna mais
 * baixa pelo `peso` (`dominio/alvenaria`, a mesma conta da `ui/Alvenaria`), com o número de colunas mandado por quem usa
 * (a regra da tela decide junto com a largura da prévia, `colunasDaMarca`). Desde 09/12 são colunas de verdade (flex), não
 * cartões posicionados por cima: quando a linha é mais alta que a coluna (a prévia ao lado, `ComPrevia` com `esticar`), a
 * sobra vai para os vãos entre os cartões (15/12; antes, o último cartão crescia e ficava com área vazia dentro) e, com um
 * cartão só, ele cresce; nenhuma coluna termina antes das outras. O conteúdo estica
 * junto se o cartão pedir (`Cartao` com `style={{ flexGrow: 1 }}`). A ordem do Tab e do leitor de tela é a das colunas (de
 * cima para baixo, da esquerda para a direita), a mesma da leitura; ao passar de uma para duas colunas, os cartões que
 * mudam de coluna são montados de novo (só ao redimensionar a janela; o que foi digitado fica, é estado de quem usa).
 */
export function CartoesDoFormulario({ colunas, vao, cartoes }: { colunas: number; vao: number; cartoes: readonly CartaoDoFormulario[] }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  // Antes da medida, uma coluna só (visível desde o primeiro quadro).
  const total = colunas > 1 && largura > 0 ? colunas : 1;
  const coluna = colunasDaAlvenaria(cartoes.map((c) => c.peso), total);
  const grupos = Array.from({ length: total }, (_, k) => cartoes.filter((_, i) => coluna[i] === k));
  return (
    <View testID="cartoes-do-formulario" onLayout={aoMedir} style={[estilos.linha, { gap: vao }]}>
      {grupos.map((grupo, k) => (
        <View key={k} style={[estilos.coluna, { gap: vao }, grupo.length > 1 ? estilos.repartirSobra : null, grupo.some((c) => c.porCima) ? estilos.porCima : null]}>
          {grupo.map((c) => (
            <View key={c.chave} style={[grupo.length === 1 ? estilos.ultimo : null, c.porCima ? estilos.porCima : null]}>{c.conteudo}</View>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexGrow: 1, flexDirection: 'row', alignItems: 'stretch' },
  coluna: { flex: 1, minWidth: 0 },
  // Coluna de um cartão só: ele cresce até a base. Com dois ou mais, a sobra vai para os vãos (15/12: o último cartão esticado
  // ficava com área vazia dentro, como a "Fonte do nome" em 2560).
  ultimo: { flexGrow: 1 },
  repartirSobra: { justifyContent: 'space-between' },
  porCima: { zIndex: 2 },
});
