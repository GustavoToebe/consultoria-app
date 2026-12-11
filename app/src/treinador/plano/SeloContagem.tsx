import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, type ChaveDeIdentificacao } from '../../tema/tokens';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/** Uma contagem do cabeçalho: o texto ("7 sessões"), o ícone e a cor de identificação (categoria, nunca situação). */
export interface Contagem {
  texto: string;
  Icone: LucideIcon;
  cor: ChaveDeIdentificacao;
}

/**
 * Contagem de cabeçalho dos editores (10/12): selo pequeno com ícone, fundo tingido e texto na cor de identificação do
 * tema (`Selo categoria`, contraste conferido em `tema/tokens.test.ts`). A cor diz de QUE é o número (sessões, exercícios,
 * séries), nunca se ele é bom ou ruim: nada de `sucesso`, `atencao` ou `perigo` aqui.
 */
export function SeloContagem({ texto, Icone, cor }: Contagem) {
  const { identificacao } = useTema();
  return <Selo texto={texto} Icone={Icone} categoria={identificacao[cor]} />;
}

/**
 * Título de bloco com as contagens ao lado (10/12): "Sessões [7 sessões] [23 exercícios] [119 séries]" ou "Exercícios [4]".
 * O título é o cabeçalho (`nivel`); os selos quebram para baixo dele em tela estreita.
 */
export function TituloComContagens({ titulo, contagens, nivel = 2, variante = 'bloco' }: {
  titulo: string; contagens: readonly Contagem[]; nivel?: 2 | 3; variante?: 'bloco' | 'rotulo';
}) {
  return (
    <View style={estilos.linha}>
      <Texto variante={variante} nivel={nivel}>{titulo}</Texto>
      {contagens.map((c) => <SeloContagem key={c.texto} {...c} />)}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5), flexShrink: 1 },
});
