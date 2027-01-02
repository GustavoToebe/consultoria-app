import type { ReactNode } from 'react';
import type { Href } from 'expo-router';
import { ChevronRight, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { contornoDoCartao } from '../../dominio/preferencias';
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
  /** No lugar do ícone (o anel do ciclo). */
  antes?: ReactNode;
  /** "×" para dispensar; ausente = o aviso não se dispensa (contrato para assinar). */
  dispensar?: { rotulo: string; aoTocar: () => void };
}

/** Um aviso do Início: ou pede uma ação (botão embaixo) ou é o cartão inteiro como link, com a seta. */
export type Aviso =
  // `recusar` = a segunda saída ao lado da ação ("Agora não"), quando o × não basta para dizer que ela pode recusar.
  | (Base & { acao: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; carregando?: boolean }; recusar?: { rotulo: string; aoTocar: () => void }; link?: undefined })
  | (Base & { link: { href: Href; rotuloAcessivel: string; aoTocar: () => void }; acao?: undefined; recusar?: undefined });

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
export function CartaoDeAviso({ testID, titulo, detalhe, Icone, cor, selo, antes, dispensar, acao, recusar, link, alturaDoCabecalho, aoMedirCabecalho }: Props) {
  const { cores, bordas, preferencias } = useTema();
  const { width } = useWindowDimensions();
  const casca = [estilos.cartao, {
    padding: espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2), backgroundColor: cores.superficie,
    borderWidth: bordas.bloco, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra,
  }];
  const cabecalho = (
    <View testID={`${testID}-cabecalho`} style={[estilos.cresce, { minHeight: alturaDoCabecalho }]}>
      <View style={estilos.cabecalho} onLayout={aoMedirCabecalho ? (e) => aoMedirCabecalho(e.nativeEvent.layout.height) : undefined}>
        {antes ?? (
          <View testID={`${testID}-icone`} aria-hidden style={[estilos.circulo, { backgroundColor: misturar(cores.superficie, cores[cor], 0.16) }]}>
            <Icone size={22} color={cores[cor]} strokeWidth={2} />
          </View>
        )}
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
  return (
    <View testID={testID} role="region" aria-label={titulo} style={casca}>
      {cabecalho}
      <View style={estilos.botoes}>
        {recusar ? <Botao testID={`${testID}-recusar`} rotulo={recusar.rotulo} tipo="secundario" aoTocar={recusar.aoTocar} style={estilos.botao} /> : null}
        <Botao testID={`${testID}-acao`} rotulo={acao.rotulo} rotuloAcessivel={acao.rotuloAcessivel} tipo="acao" cheio carregando={acao.carregando} aoTocar={acao.aoTocar} style={estilos.botao} />
      </View>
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
  botoes: { flexDirection: 'row', gap: espaco(1) },
  botao: { flex: 1 },
  // O "×" (alvo de 44) avança no recuo do cartão: o desenho fica na linha do título.
  dispensar: { marginTop: -espaco(1), marginRight: -espaco(1) },
  seta: { alignSelf: 'center' },
});
