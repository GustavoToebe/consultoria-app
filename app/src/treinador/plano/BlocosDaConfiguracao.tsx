import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

export interface BlocoDaConfiguracao {
  titulo: string;
  conteudo: ReactNode;
  /** Só para texto de várias linhas (Orientações): ocupa a sobra da linha, em vez de parar em {@link LARGURA_DO_BLOCO}. */
  largo?: boolean;
}

/** Nenhum campo de uma linha passa disto (22/12): o bloco inteiro para aqui e a sobra da tela muito larga fica à direita. */
export const LARGURA_DO_BLOCO = 640;
const VAO = espaco(4);
/** Largura mínima de cada bloco para mais um caber ao lado: três com o menu aberto em 1280. */
const MINIMO_DO_BLOCO = 290;

/**
 * Os blocos da "Configuração do plano" lado a lado (22/12), a mesma peça nos três editores: título pequeno, os campos embaixo e
 * vão fixo entre eles. Três por linha na tela larga, dois na média (o que sobra desce) e um no celular, só pela quebra de linha
 * (sem medir: nada salta ao abrir). A altura é a do conteúdo de cada um, sem esticar até o vizinho.
 */
export function BlocosDaConfiguracao({ blocos }: { blocos: readonly BlocoDaConfiguracao[] }) {
  return (
    <View testID="blocos-da-configuracao" style={estilos.blocos}>
      {blocos.map((b) => (
        <View key={b.titulo} role="group" aria-label={b.titulo} testID="bloco-da-configuracao" style={[estilos.bloco, b.largo ? null : estilos.comTeto]}>
          <Texto variante="secao" nivel={3}>{b.titulo}</Texto>
          {b.conteudo}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: VAO, rowGap: espaco(3) },
  bloco: { flexGrow: 1, flexShrink: 1, flexBasis: MINIMO_DO_BLOCO, minWidth: 0, gap: espaco(1.5) },
  comTeto: { maxWidth: LARGURA_DO_BLOCO },
});
