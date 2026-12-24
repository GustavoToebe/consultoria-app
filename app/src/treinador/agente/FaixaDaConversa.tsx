import { ArrowLeft, CircleHelp, X } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { GRUPOS_DO_OVER } from '../../ajuda/conteudo';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { usePortalDaFolha } from '../../ui/Folha';
import { useConfirmacaoPorCima } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { focarNaConversa, useAgente } from './agente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

const ID_DO_VOLTAR = 'voltar-na-conversa';

/** A linha fixa abaixo do topo: o caminho de volta do guia, do grupo ou da busca; no começo, o convite da primeira vez. Nula sem nada disso. */
export function useFaixaDaConversa(): ReactNode {
  const { guia, passo, mensagens, enviando } = useAgente()!;
  const { preferencias } = usePreferenciasDoBalao();
  if (guia) return <Voltar titulo={`Como usar o ${NOME_DO_AGENTE}`} />;
  if (passo) return <Voltar titulo={passo.pedido ? 'Para qual aluno?' : GRUPOS_DO_OVER[passo.grupo].titulo} comCampo={!!passo.pedido} />;
  if (!preferencias || preferencias.guiaVisto || mensagens.length || enviando) return null;
  return <PrimeiraVez />;
}

function Voltar({ titulo, comCampo = false }: { titulo: string; comCampo?: boolean }) {
  const { voltar } = useAgente()!;
  // Na folha (celular), o Esc e o voltar do aparelho chegam a ela: aqui eles saem desta parte antes de fechá-la.
  useConfirmacaoPorCima(true, usePortalDaFolha()?.nome, voltar);
  const { width } = useWindowDimensions();
  // Quem tocou saiu da tela: o foco vai ao Voltar. A busca, onde há teclado de mesa, foca o próprio campo.
  const noCampo = comCampo && width >= LARGURA_MENU_LATERAL;
  useEffect(() => { if (!noCampo) focarNaConversa(ID_DO_VOLTAR); }, [titulo, noCampo]);
  return (
    <View style={estilos.linha}>
      <View nativeID={ID_DO_VOLTAR}><Botao rotulo="Voltar" tipo="secundario" tamanho="pequeno" Icone={ArrowLeft} cheio={false} aoTocar={voltar} /></View>
      <Texto variante="bloco" nivel={3} numberOfLines={1} style={estilos.texto}>{titulo}</Texto>
    </View>
  );
}

/** Só convida: o guia nunca abre sozinho. Some para sempre, para esta pessoa neste aparelho, ao abrir o guia ou no X. */
function PrimeiraVez() {
  const { abrirGuia } = useAgente()!;
  const { cores } = useTema();
  const { mudar } = usePreferenciasDoBalao();
  return (
    <View testID="primeira-vez-no-over" style={estilos.linha}>
      <CircleHelp size={18} color={cores.textoSuave} aria-hidden />
      <Texto variante="suave" style={estilos.texto}>Primeira vez aqui?</Texto>
      <Botao rotulo="Veja como usar" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={abrirGuia} />
      <IconeBotao Icone={X} compacto rotulo="Dispensar a dica" aoTocar={() => { mudar({ guiaVisto: true }); focarNaConversa(); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flex: 1, minWidth: 0 },
});
