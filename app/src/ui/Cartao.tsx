import { Card } from '../components/ui/card';
import { CalendarDays, ChevronDown, ChevronUp } from 'lucide-react-native';
import { Children, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { contornoDoCartao } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { BORDA_BLOCO, espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, LINHA_DA_FAIXA, RAIO } from '../tema/tokens';
import { Texto } from './Texto';

interface Props {
  children: ReactNode;
  titulo?: string;
  /** Uma linha `suave` abaixo do título, no lugar de texto solto de explicação. */
  descricao?: string;
  /**
   * Uma linha de dado abaixo do título que fica à vista também com o cartão recolhido ("Objetivo: hipertrofia"). Texto vira
   * `Texto`; outra peça (os selos dos totais do "Resumo da semana", 12/12) entra como está.
   */
  resumo?: ReactNode;
  /**
   * Só com `recolhivel`: o que fica à vista enquanto o cartão está fechado e some ao abrir (o começo do recado do treinador,
   * `aluno/RecadoDoTreinador`). Fora do botão do título, então não entra no nome dele.
   */
  resumoFechado?: ReactNode;
  /** Faixa de grupo (`CabecalhoDeGrupo`) rente às bordas, no lugar do título: o conteúdo ganha o padding só embaixo. */
  cabecalho?: ReactNode;
  /** Botões do cartão, à direita do título. */
  acoes?: ReactNode;
  /** Botões fixos na base do cartão: numa grade, ficam alinhados entre cartões de alturas diferentes. */
  rodape?: ReactNode;
  /** O título vira botão que recolhe e expande o conteúdo (as `acoes` ficam sempre visíveis). */
  recolhivel?: boolean;
  /** Só vale com `recolhivel`: padrão `true` (seção nasce fechada, regra de 18/11); `recolhido={false}` só onde a tela precisa abrir (uso do aluno). */
  recolhido?: boolean;
  /**
   * Só com `recolhivel`: o estado passa a ser de quem chama (`recolhido` manda, a cada render) e o toque chama este aviso
   * (quem lembra o estado no aparelho, `usePainelRecolhivel`). Sem ele, o cartão guarda o próprio estado, como sempre.
   */
  aoAlternar?: () => void;
  /** Nível do título para o leitor de tela; padrão h2 (o h1 é o `Cabecalho` da tela). */
  nivel?: 2 | 3;
  /**
   * Título e ações numa faixa (`superficie3`, linha `divisor` embaixo) rente às bordas: marca onde a seção começa (reunião de
   * 29/10, "tudo parece uma coisa só, sem início e fim"). Ligada em todo cartão com título; `faixa={false}` só onde a
   * faixa atrapalha (cartão de destaque com cor própria, por exemplo).
   */
  faixa?: boolean;
  /**
   * O período que o cartão mostra, numa pílula embaixo do título ("Pasta em uso: 01/10 a 31/10", "Desde o primeiro
   * registro"): cada visão do Histórico diz o que está mostrando (Frente G, D15).
   */
  periodo?: string;
  /** Antes do título, na mesma linha: a bolinha na cor do estado nos grupos da lista de alunos. Decorativo: o título diz o estado. */
  marcador?: ReactNode;
  /**
   * Peça pequena colada à direita do título, na mesma linha e fora do h2 (selo de contexto como "Perfil: Administrador", botão
   * de ícone do próprio título); quebra para a linha de baixo quando não cabe. Ações do cartão vão em `acoes`. Mesmo nome do `Cabecalho`.
   * Peça que só aparece com o dado: `null` enquanto ausente reserva o lugar (`undefined` troca a árvore e remonta o título).
   */
  aoLadoDoTitulo?: ReactNode;
  /**
   * O corpo (cartão com título ou `cabecalho`) cresce até a base do cartão esticado (`style={{ flexGrow: 1 }}` numa linha
   * `stretch`), para os filhos com `flexGrow` (campo `preencher`, prévia) ocuparem a sobra em vez de deixá-la no fim.
   */
  preencher?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Cartão do visual-ponytail (17/11): superfície, contorno sutil (`divisor`, 1 px; 2 px com "bordas reforçadas"; `bordaCampo`
 * no contraste alto, `contornoDoCartao`), cantos de 20 px e a `sombra` do tema, que é quem separa o cartão da página; o
 * título fica no próprio cartão, com o filete `divisor` embaixo (divisória interna: não acompanha o contorno no contraste alto). Separa seções, dias, exercícios.
 */
export function Cartao({ children, cabecalho, titulo, descricao, resumo, resumoFechado, acoes, rodape, recolhivel, recolhido = true, aoAlternar, nivel = 2, faixa = true, marcador, periodo, aoLadoDoTitulo, preencher, style }: Props) {
  const { cores, bordas, preferencias } = useTema();
  const { width } = useWindowDimensions();
  const [fechadoAqui, setFechado] = useState(recolhivel ? recolhido : false);
  const fechado = recolhivel && aoAlternar ? recolhido : fechadoAqui;
  const Seta = fechado ? ChevronDown : ChevronUp;
  const recuo = espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  const comFaixa = faixa && !cabecalho && !!(titulo || acoes);
  const rente = !!cabecalho || comFaixa;
  // Faixa sem nada embaixo (recolhido, ou vazio dito na própria faixa): sem o filete, que dobraria a borda do cartão.
  const semCorpo = Children.toArray(children).length === 0;
  const soAFaixa = fechado || (semCorpo && !rodape);
  const alternar = () => (aoAlternar ? aoAlternar() : setFechado((v) => !v));
  // 12/12 (Gustavo: "a barra inteira" recolhe e expande): na web, o clique em qualquer ponto da faixa alterna, menos em
  // botão, link ou campo dela (o título, que já alterna e é o alvo do teclado; o ⓘ; as ações). Sem segundo botão.
  const naFaixa = titulo && recolhivel && Platform.OS === 'web' ? {
    onClick: (e: { target: unknown; currentTarget: unknown }) => {
      // Só controle de dentro da própria faixa barra o clique (um ancestral focável fora dela não conta).
      const alvo = (e.target as HTMLElement | null)?.closest?.(CONTROLE);
      if (!alvo || !(e.currentTarget as HTMLElement).contains(alvo)) alternar();
    },
  } : null;
  const tituloDoCartao = titulo && recolhivel ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${fechado ? 'recolhido' : 'expandido'}`}
      accessibilityState={{ expanded: !fechado }}
      aria-expanded={!fechado}
      onPress={alternar}
      style={({ pressed }) => [estilos.tituloBotao, { opacity: pressed ? 0.7 : 1 }]}>
      {marcador ?? null}
      <Texto variante="bloco" nivel={nivel} style={estilos.titulo}>{titulo}</Texto>
      <Seta size={18} color={cores.textoSuave} />
    </Pressable>
  ) : titulo && marcador ? (
    <View style={estilos.comMarcador}>{marcador}<Texto variante="bloco" nivel={nivel} style={estilos.titulo}>{titulo}</Texto></View>
  ) : titulo ? <Texto variante="bloco" nivel={nivel} style={estilos.titulo}>{titulo}</Texto> : null;
  return (
    <Card testID="cartao" style={[estilos.cartao, { borderWidth: bordas.bloco, backgroundColor: cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra, padding: rente ? 0 : recuo }, rente ? estilos.comCabecalho : null, style]}>
      {cabecalho ?? null}
      {titulo || acoes ? (
        <View {...naFaixa} style={[estilos.topo, naFaixa ? estilos.clicavel : null, comFaixa ? [estilos.faixa, { backgroundColor: cores.superficie, borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco, paddingHorizontal: recuo }, soAFaixa ? estilos.faixaFechada : null] : null]}>
          <View style={estilos.tituloEDescricao}>
            {/* Fora do botão do recolhível e do h2: a peça não entra no nome do título nem vira botão dentro de botão. */}
            {titulo && aoLadoDoTitulo !== undefined ? (
              <View testID="linha-do-titulo" style={estilos.linhaDoTitulo}>{tituloDoCartao}{aoLadoDoTitulo}</View>
            ) : tituloDoCartao}
            {periodo ? (
              <View style={[estilos.periodo, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]} accessibilityLabel={`Período: ${periodo}`}>
                <CalendarDays size={14} color={cores.texto} />
                <Texto numerico variante="pequeno" cor={cores.texto} style={estilos.textoDoPeriodo}>{periodo}</Texto>
              </View>
            ) : null}
            {typeof resumo === 'string' ? <Texto style={[estilos.resumo, titulo && recolhivel ? estilos.resumoSobAlvo : null]}>{resumo}</Texto>
              : resumo ? <View style={titulo && recolhivel ? estilos.resumoSobAlvo : null}>{resumo}</View> : null}
            {/* Tocar no texto cortado abre: na web quem trata é o clique da faixa (`naFaixa`); no celular, este toque (fora do leitor de tela). */}
            {!resumoFechado || !fechado ? null : naFaixa ? <View style={estilos.resumoSobAlvo}>{resumoFechado}</View>
              : <Pressable accessible={false} onPress={alternar} style={estilos.resumoSobAlvo}>{resumoFechado}</Pressable>}
            {descricao && !fechado ? <Texto variante="suave" style={estilos.descricao}>{descricao}</Texto> : null}
          </View>
          {acoes ? <View style={estilos.acoes}>{acoes}</View> : null}
        </View>
      ) : null}
      {fechado || (rente && semCorpo) ? null : rente ? <View style={[estilos.corpo, { padding: recuo }, preencher ? estilos.preencher : null]}>{children}</View> : children}
      {rodape && !fechado ? <View style={[estilos.rodape, rente ? { paddingHorizontal: recuo, paddingBottom: recuo } : null]}>{rodape}</View> : null}
    </Card>
  );
}

/** O que, clicado na faixa, faz o que é seu e não recolhe o cartão (o título, o ⓘ, as ações, campos e afins). */
const CONTROLE = 'button, a, input, textarea, select, [role="button"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"], [role="combobox"], [tabindex]:not([tabindex="-1"])';

const estilos = StyleSheet.create({
  cartao: { borderWidth: BORDA_BLOCO, borderRadius: RAIO, gap: espaco(2) },
  comCabecalho: { overflow: 'hidden', gap: 0 },
  corpo: { gap: espaco(2) },
  preencher: { flexGrow: 1 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
  tituloEDescricao: { flexShrink: 1, flexGrow: 1, flexBasis: 200, gap: 2 },
  titulo: { flexShrink: 1 },
  comMarcador: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  faixa: { paddingVertical: espaco(1.5), borderBottomWidth: LINHA_DA_FAIXA },
  faixaFechada: { borderBottomWidth: 0 },
  tituloBotao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1, minHeight: 44 },
  periodo: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: espaco(1.25), maxWidth: '100%', marginTop: 2 },
  textoDoPeriodo: { fontFamily: fontes.semi, flexShrink: 1 },
  // Recolhível: o título é um botão de 44 px; o resumo cola embaixo dele, sem somar o respiro do alvo.
  resumo: { maxWidth: LARGURA_TEXTO_CORRIDO },
  descricao: { maxWidth: LARGURA_TEXTO_CORRIDO },
  resumoSobAlvo: { marginTop: -espaco(0.5) },
  acoes: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap', maxWidth: '100%' },
  // A faixa do recolhível é alvo de clique inteira (web).
  clicavel: { cursor: 'pointer' },
  // `marginTop: 'auto'` empurra o rodapé para a base quando o cartão é esticado pela grade.
  rodape: { marginTop: 'auto' },
});
