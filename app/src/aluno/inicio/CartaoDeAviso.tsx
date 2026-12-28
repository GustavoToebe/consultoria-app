import type { Href } from 'expo-router';
import { ChevronRight, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { contornoDoCartao, escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, misturar, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

interface Base {
  testID: string;
  titulo: string;
  /** Ao lado do selo quando cabe; senão desce para a linha de baixo, em até duas linhas. */
  detalhe?: string;
  Icone: LucideIcon;
  /** Cor do ícone pela situação: `atencao` (decisão do aluno), `perigo` (atrasado), `acao` (no prazo, novidade) ou `textoSuave` (do app). */
  cor: 'atencao' | 'perigo' | 'acao' | 'textoSuave';
  selo?: { texto: string; tipo: TipoSelo };
  /** "×" para dispensar; ausente = o aviso não se dispensa (contrato para assinar). */
  dispensar?: { rotulo: string; aoTocar: () => void };
}

interface AcaoDoAviso { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; carregando?: boolean }

/**
 * Um aviso do Início: ou pede uma ação (botão embaixo) ou é o cartão inteiro como link, com a seta. `outraAcao`: a segunda
 * escolha (o ranking), com o contorno do secundário para não parecer escondida; ao lado da primeira quando cabe, senão embaixo.
 */
export type Aviso =
  | (Base & { acao: AcaoDoAviso; outraAcao?: AcaoDoAviso; link?: undefined })
  | (Base & { link: { href: Href; rotuloAcessivel: string; aoTocar: () => void }; acao?: undefined; outraAcao?: undefined });

/** Largura em que "Não quero aparecer" cabe numa linha, no tamanho de texto padrão. */
const MINIMO_DE_CADA_ACAO = 190;

type Props = Aviso & {
  /** Altura mínima do cabeçalho, para avisos empilhados ficarem iguais (`AvisosDoInicio`). */
  alturaDoCabecalho?: number;
  /** A altura natural do cabeçalho, sem o mínimo. */
  aoMedirCabecalho?: (altura: number) => void;
};

/**
 * O cartão de aviso do Início do aluno ("tem algo para você fazer"), um desenho só para todos (23/12): casca do `Cartao`,
 * ícone num círculo de 44 no alto, título, selo e detalhe e, embaixo, o botão tonal na largura do cartão. O cabeçalho
 * cresce, então o botão fica na base quando a linha estica os cartões. Quem monta e posiciona é o `AvisosDoInicio`.
 */
export function CartaoDeAviso({ testID, titulo, detalhe, Icone, cor, selo, dispensar, acao, outraAcao, link, alturaDoCabecalho, aoMedirCabecalho }: Props) {
  const { cores, bordas, fatorTexto, preferencias } = useTema();
  const { width } = useWindowDimensions();
  const casca = [estilos.cartao, {
    padding: espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2), backgroundColor: cores.superficie,
    borderWidth: bordas.bloco, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra,
  }];
  const cabecalho = (
    <View testID={`${testID}-cabecalho`} style={[estilos.cresce, { minHeight: alturaDoCabecalho }]}>
      <View style={estilos.cabecalho} onLayout={aoMedirCabecalho ? (e) => aoMedirCabecalho(e.nativeEvent.layout.height) : undefined}>
        <View testID={`${testID}-icone`} aria-hidden style={[estilos.circulo, { backgroundColor: misturar(cores.superficie, cores[cor], 0.16) }]}>
          <Icone size={22} color={cores[cor]} strokeWidth={2} />
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={2}>{titulo}</Texto>
          <View style={estilos.linha}>
            {selo ? <Selo texto={selo.texto} tipo={selo.tipo} pilula /> : null}
            {detalhe ? <Texto testID={`${testID}-detalhe`} variante="suave" numberOfLines={2} style={estilos.detalhe}>{detalhe}</Texto> : null}
          </View>
        </View>
        {dispensar ? <View style={estilos.dispensar}><IconeBotao Icone={X} rotulo={dispensar.rotulo} aoTocar={dispensar.aoTocar} /></View> : null}
        {link ? <View style={estilos.seta}><ChevronRight size={20} color={cores.textoSuave} /></View> : null}
      </View>
    </View>
  );
  if (link) {
    return (
      <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={link.rotuloAcessivel} {...propsDeLink(link.href, link.aoTocar)}
        style={(estado) => [casca, sobre(estado) && { borderColor: cores.bordaCampo }]}>
        {cabecalho}
      </Pressable>
    );
  }
  const principal = <Botao testID={`${testID}-acao`} {...acao} tipo="acao" cheio />;
  const divide = { flexGrow: 1, flexBasis: escalar(MINIMO_DE_CADA_ACAO, fatorTexto) };
  return (
    <View testID={testID} role="region" aria-label={titulo} style={casca}>
      {cabecalho}
      {outraAcao ? (
        <View style={estilos.acoes}>
          <View style={divide}>{principal}</View>
          <View style={divide}><Botao testID={`${testID}-outra-acao`} {...outraAcao} tipo="secundario" cheio /></View>
        </View>
      ) : principal}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1, gap: espaco(1.5), borderRadius: RAIO },
  cresce: { flexGrow: 1 },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  circulo: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: ALVO_TOQUE / 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  // 22 = a altura do selo: a linha tem a mesma altura com e sem ele.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5), minHeight: 22 },
  detalhe: { flexShrink: 1, maxWidth: '100%' },
  // O "×" (alvo de 44) avança no recuo do cartão: o desenho fica na linha do título.
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  dispensar: { marginTop: -espaco(1), marginRight: -espaco(1) },
  seta: { alignSelf: 'center' },
});
