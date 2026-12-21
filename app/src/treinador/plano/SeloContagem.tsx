import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { corDeIdentificacaoDoTipo, type CorDoTipoDeSerie } from '../../dominio/coresDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE, type CorDeIdentificacao } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/**
 * Uma contagem do cabeçalho: o texto ("7 sessões"), o ícone e a cor de identificação (categoria, nunca situação): uma chave da
 * paleta ou, no "N de trabalho", a cor do Working set do treinador (HEX derivado para o tema, `corDeIdentificacaoDoTipo`).
 */
export interface Contagem {
  texto: string;
  Icone: LucideIcon;
  cor: CorDoTipoDeSerie;
  /** Explica o número ("Séries de trabalho (Working set)"): dica do mouse na web e parte do nome acessível. */
  dica?: string;
}

/**
 * Contagem de cabeçalho dos editores (10/12): selo pequeno com ícone, fundo tingido e texto na cor de identificação do
 * tema (`Selo categoria`, contraste conferido em `tema/tokens.test.ts`). A cor diz de QUE é o número (sessões, exercícios,
 * séries, de trabalho), nunca se ele é bom ou ruim: nada de `sucesso`, `atencao` ou `perigo` aqui. Com `dica` (11/12, o
 * "9 de trabalho"), a dica vai no `title` do nó (o react-native-web não repassa `title`) e o leitor ouve "texto, dica".
 */
/** O tom da contagem no tema em uso (o HEX com o contraste alto, como a série do tipo). */
function useTomDaContagem(cor: CorDoTipoDeSerie): CorDeIdentificacao | undefined {
  const { cores, variante, identificacao, preferencias } = useTema();
  return corDeIdentificacaoDoTipo(cor, identificacao, cores, variante, preferencias?.contraste === 'ALTO') ?? undefined;
}

export function SeloContagem({ texto, Icone, cor, dica }: Contagem) {
  const selo = <Selo texto={texto} Icone={Icone} categoria={useTomDaContagem(cor)} />;
  if (!dica) return selo;
  // Como o selo da série no Prescrito: o selo sai da leitura e o leitor ouve o texto com a dica, uma vez só.
  return (
    <View ref={(no) => { elementoDaWeb(no)?.setAttribute('title', dica); }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants">{selo}</View>
      <Texto style={estilos.soParaLeitor}>{`${texto}, ${dica}`}</Texto>
    </View>
  );
}

/**
 * Os selos lado a lado, quebrando para baixo em tela estreita; `rotulo` dá nome ao grupo ("Totais da sessão"). Com
 * `forma="colunas"` (12/12, painel estreito como a coluna do Resumo da sessão): uma faixa de colunas iguais que ocupa a
 * largura, cada uma com o número em destaque e o rótulo curto embaixo, nas mesmas cor e ícone do selo, sem quebrar o trio.
 */
export function LinhaDeContagens({ contagens, rotulo, forma = 'selos' }: { contagens: readonly Contagem[]; rotulo?: string; forma?: 'selos' | 'colunas' }) {
  return (
    <View style={forma === 'colunas' ? estilos.colunas : estilos.linha} role={rotulo ? 'group' : undefined} aria-label={rotulo}>
      {contagens.map((c) => (forma === 'colunas' ? <ColunaDeContagem key={c.texto} {...c} /> : <SeloContagem key={c.texto} {...c} />))}
    </View>
  );
}

/**
 * "15 de trabalho" → ["15", "de trabalho", true]; "Cardio 20 min" → ["20 min", "Cardio", false]: o número em destaque e o
 * rótulo curto; o terceiro diz se o número vem antes no texto (a coluna mantém a ordem de leitura do selo).
 */
export function partesDaContagem(texto: string): [numero: string, rotulo: string, numeroPrimeiro: boolean] {
  const antes = /^(\d[\d.,]*)\s+(.+)$/.exec(texto);
  if (antes) return [antes[1], antes[2], true];
  const depois = /^(.+?)\s+(\d.*)$/.exec(texto);
  return depois ? [depois[2], depois[1], false] : [texto, '', true];
}

/** Uma coluna da faixa: fundo tingido e texto na cor de identificação (o par do `Selo categoria`, contraste já conferido). */
function ColunaDeContagem({ texto, Icone, cor, dica }: Contagem) {
  const { cores } = useTema();
  const tom = useTomDaContagem(cor);
  const tinta = tom?.cor ?? cores.texto;
  const fundo = tom?.fundo ?? cores.superficie2;
  const [numero, rotulo, numeroPrimeiro] = partesDaContagem(texto);
  const pequeno = rotulo ? <Texto style={[estilos.rotuloDaColuna, { color: tinta }]}>{rotulo}</Texto> : null;
  // O texto inteiro num nó só, na ordem do selo ("15\nde trabalho", "Cardio\n20 min"): o leitor e a busca por texto leem
  // "15 de trabalho" e "Cardio 20 min", como no selo.
  const corpo = (
    <View style={[estilos.coluna, { backgroundColor: fundo }]}>
      <Icone size={14} color={tinta} strokeWidth={2.5} aria-hidden />
      <Texto numerico style={[estilos.numero, { color: tinta }]} numberOfLines={2}>
        {numeroPrimeiro ? <>{numero}{pequeno ? '\n' : ''}{pequeno}</> : <>{pequeno}{'\n'}{numero}</>}
      </Texto>
    </View>
  );
  if (!dica) return <View style={estilos.celula}>{corpo}</View>;
  return (
    <View style={estilos.celula} ref={(no) => { elementoDaWeb(no)?.setAttribute('title', dica); }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.cresce}>{corpo}</View>
      <Texto style={estilos.soParaLeitor}>{`${texto}, ${dica}`}</Texto>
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
  // Colunas iguais na largura toda; com uma quarta (cardio) e pouco espaço, quebram em 2 × 2 em vez de espremer.
  colunas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), alignSelf: 'stretch' },
  celula: { flexGrow: 1, flexShrink: 1, flexBasis: 72, minWidth: 72 },
  cresce: { flexGrow: 1 },
  coluna: { flexGrow: 1, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25), gap: 2 },
  numero: { fontFamily: fontes.semi, fontSize: 20, lineHeight: 26 },
  rotuloDaColuna: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16 },
});
