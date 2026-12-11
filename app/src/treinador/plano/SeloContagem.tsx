import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, type ChaveDeIdentificacao } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/** Uma contagem do cabeçalho: o texto ("7 sessões"), o ícone e a cor de identificação (categoria, nunca situação). */
export interface Contagem {
  texto: string;
  Icone: LucideIcon;
  cor: ChaveDeIdentificacao;
  /** Explica o número ("Séries de trabalho (Working set)"): dica do mouse na web e parte do nome acessível. */
  dica?: string;
}

/**
 * Contagem de cabeçalho dos editores (10/12): selo pequeno com ícone, fundo tingido e texto na cor de identificação do
 * tema (`Selo categoria`, contraste conferido em `tema/tokens.test.ts`). A cor diz de QUE é o número (sessões, exercícios,
 * séries, de trabalho), nunca se ele é bom ou ruim: nada de `sucesso`, `atencao` ou `perigo` aqui. Com `dica` (11/12, o
 * "9 de trabalho"), a dica vai no `title` do nó (o react-native-web não repassa `title`) e o leitor ouve "texto, dica".
 */
export function SeloContagem({ texto, Icone, cor, dica }: Contagem) {
  const { identificacao } = useTema();
  const selo = <Selo texto={texto} Icone={Icone} categoria={identificacao[cor]} />;
  if (!dica) return selo;
  // Como o selo da série no Prescrito: o selo sai da leitura e o leitor ouve o texto com a dica, uma vez só.
  return (
    <View ref={(no) => { elementoDaWeb(no)?.setAttribute('title', dica); }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants">{selo}</View>
      <Texto style={estilos.soParaLeitor}>{`${texto}, ${dica}`}</Texto>
    </View>
  );
}

/** Os selos lado a lado, quebrando para baixo em tela estreita; `rotulo` dá nome ao grupo ("Totais da sessão"). */
export function LinhaDeContagens({ contagens, rotulo }: { contagens: readonly Contagem[]; rotulo?: string }) {
  return (
    <View style={estilos.linha} role={rotulo ? 'group' : undefined} aria-label={rotulo}>
      {contagens.map((c) => <SeloContagem key={c.texto} {...c} />)}
    </View>
  );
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
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5), flexShrink: 1 },
});
