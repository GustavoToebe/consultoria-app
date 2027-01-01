import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

interface Props {
  titulo: string;
  /** Alça de arrastar no começo da linha. */
  alca?: ReactNode;
  /** A posição por extenso, pequena, em cima do título ("Refeição 2 de 5"), como o "Exercício N de M" do treino. Fica fora do título. */
  contexto?: string;
  /** Linha de resumo do item fechado ("2×10 · com vídeo"). */
  resumo?: string;
  /** Contagens do item fechado em selos (`LinhaDeContagens`, 12/12: "3 itens" e "2 opções" da refeição), abaixo do título. */
  contagens?: ReactNode;
  /**
   * Embaixo do título e das ações, na largura toda, aberto ou fechado: o que a linha de texto não carrega (o subtotal da
   * refeição com P/C/G, C66). Não abre nem fecha o item.
   */
  detalhe?: ReactNode;
  selo?: { texto: string; tipo: TipoSelo };
  aberto: boolean;
  /** Sem ele, o item fica sempre aberto (o inspetor dos editores em duas colunas): título fixo, sem chevron. */
  aoAlternar?: () => void;
  /** Com `aoMover`, as setas ↑↓ (desabilitadas na ponta da lista). */
  posicao?: number;
  total?: number;
  aoMover?: (delta: -1 | 1) => void;
  /** Nome do item no leitor de tela das setas ("pergunta", "refeição"). */
  nomeDoItem: string;
  /** Depois do chevron: ⋯ ou lixeira. */
  remover?: ReactNode;
  /** Faixa de grupo (`superficie3`, rente às bordas do cartão) em vez de linha simples. */
  faixa?: boolean;
}

/**
 * Cabeçalho de item editável em lista (refeição, item de mobilidade, pergunta, seção, plano do pacote), com a mesma
 * gramática em todos os editores (padrão das telas de 19/10): título e resumo (tocar abre/fecha) · setas ↑↓ = mover ·
 * chevron = abrir/fechar · remover. O chevron nunca move e a seta nunca abre. Sem `aoAlternar`, o título é só texto.
 */
export function CabecalhoDoItem({ titulo, alca, contexto, resumo, contagens, detalhe, selo, aberto, aoAlternar, posicao = 0, total = 1, aoMover, nomeDoItem, remover, faixa }: Props) {
  const { cores } = useTema();
  // No celular o título já é estreito ao lado das ações: a alça vai para a linha do detalhe (o subtotal da refeição).
  const alcaEmbaixo = useWindowDimensions().width < TELA_ESTREITA && !!detalhe;
  const Seta = aberto ? ChevronUp : ChevronDown;
  // Sem abrir nem mover (o inspetor), as ações são poucas: o detalhe fica junto do título e elas se centralizam no bloco todo.
  const detalheAoLado = !!detalhe && !aoAlternar && !(aoMover && total > 1);
  const textos = <>
    {contexto ? <Texto variante="pequeno" numerico>{contexto}</Texto> : null}
    <Texto variante="bloco" nivel={aoAlternar ? undefined : 3} style={estilos.titulo}>{titulo}</Texto>
    {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
    {contagens ? <View style={estilos.contagens}>{contagens}</View> : null}
    {selo ? <View style={estilos.selo}><Selo texto={selo.texto} tipo={selo.tipo} /></View> : null}
    {detalheAoLado ? <View style={estilos.contagens}>{detalhe}</View> : null}
  </>;
  const estiloDaFaixa = faixa && [estilos.faixa, { backgroundColor: cores.superficie3, borderColor: cores.borda }];
  const linha = (
    <View style={[estilos.linha, (!detalhe || detalheAoLado) && estiloDaFaixa]}>
      {/* A alça entra no recuo da faixa: no celular o título já é estreito ao lado das ações. */}
      {alca && !alcaEmbaixo ? <View style={faixa ? estilos.alcaNaFaixa : null}>{alca}</View> : null}
      {aoAlternar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${contexto ? `${contexto}: ` : ''}${titulo}, ${aberto ? 'aberto' : 'fechado'}`}
          accessibilityState={{ expanded: aberto }}
          aria-expanded={aberto}
          onPress={aoAlternar}
          style={({ pressed }) => [estilos.textos, { opacity: pressed ? 0.7 : 1 }]}>
          {textos}
        </Pressable>
      ) : <View style={estilos.textos}>{textos}</View>}
      <View style={estilos.acoes}>
        {aoMover && total > 1 ? (
          <>
            <IconeBotao Icone={ArrowUp} rotulo={`Subir ${nomeDoItem}`} desabilitado={posicao === 0} aoTocar={() => aoMover(-1)} />
            <IconeBotao Icone={ArrowDown} rotulo={`Descer ${nomeDoItem}`} desabilitado={posicao === total - 1} aoTocar={() => aoMover(1)} />
          </>
        ) : null}
        {aoAlternar ? <IconeBotao Icone={Seta} rotulo={`${aberto ? 'Fechar' : 'Abrir'} ${nomeDoItem}`} aoTocar={aoAlternar} /> : null}
        {remover}
      </View>
    </View>
  );
  // O detalhe desce para a largura toda, abaixo do título e das ações: ao lado dos 4 botões, no celular, sobravam uns
  // 150 px e o subtotal se partia em várias linhas. Fora do botão de abrir, o leitor de tela também o alcança.
  return detalhe && !detalheAoLado ? <View style={estiloDaFaixa}>{linha}{alca && alcaEmbaixo
    ? <View style={estilos.detalheComAlca}><View style={estilos.alcaNaFaixa}>{alca}</View><View style={estilos.detalheAoLadoDaAlca}>{detalhe}</View></View>
    : <View style={estilos.detalhe}>{detalhe}</View>}</View> : linha;
}

/** Abaixo desta largura de janela a alça sai do lado do título (a mesma medida das opções da refeição). */
export const TELA_ESTREITA = 480;

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  faixa: { borderBottomWidth: 1, borderTopLeftRadius: RAIO, borderTopRightRadius: RAIO, paddingLeft: espaco(2), paddingRight: espaco(1), paddingVertical: espaco(0.5) },
  alcaNaFaixa: { marginLeft: -espaco(2) },
  detalheComAlca: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), paddingBottom: espaco(0.5) },
  detalheAoLadoDaAlca: { flex: 1 },
  textos: { flex: 1, minHeight: ALVO_TOQUE, justifyContent: 'center', gap: 1 },
  titulo: { fontSize: 16, lineHeight: 22 },
  selo: { flexDirection: 'row', marginTop: 2 },
  contagens: { marginTop: 2 },
  detalhe: { paddingBottom: espaco(0.5) },
  acoes: { flexDirection: 'row', alignItems: 'center' },
});
