import { Platform, StyleSheet, View } from 'react-native';

import { seloDoEditor, type SituacaoDoEditor } from '../../dominio/barraDoEditor';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

interface Props {
  situacao: SituacaoDoEditor;
  salvoAs: Date | null;
  /** A falha do último salvar ("Sem conexão…"): fica à vista, em vermelho, para ninguém fechar a aba sem saber. */
  mensagemDeErro?: string | null;
  /** Dica do navegador (web), só com dado que já existe ("Salvo às 14:32"). Sem dado de autor: não se inventa "salvo por". */
  dica?: string;
}

/**
 * Estado do salvamento dos editores (10/12), no texto do corpo e com o ponto na cor dele: "● Salvo às 14:32" verde,
 * "● Alterações não salvas" âmbar (pedido do Gustavo: alguém precisa agir), "● Salvando…" neutro e a falha em vermelho,
 * com a mensagem ao lado. O texto vem de `seloDoEditor` (o do modelo, sem a publicação: ela tem selo próprio). Região viva
 * educada: o leitor de tela ouve a troca sem perder o foco.
 */
export function IndicadorDeSalvamento({ situacao, salvoAs, mensagemDeErro, dica }: Props) {
  const { cores } = useTema();
  const selo = seloDoEditor(situacao, salvoAs, null);
  const cor = selo.naoSalvo ? cores.atencao : selo.tipo === 'neutro' ? cores.textoSuave : cores[selo.tipo];
  const perigo = selo.tipo === 'perigo';
  return (
    <View style={estilos.linha} testID="indicador-de-salvamento" accessibilityLiveRegion="polite" ref={(no) => dicaNaWeb(no, dica)}>
      <View aria-hidden style={[estilos.ponto, { backgroundColor: cor }]} />
      <Texto cor={perigo ? cores.perigo : cores.texto} style={estilos.texto}>{selo.texto}</Texto>
      {situacao === 'erro' && mensagemDeErro ? <Texto cor={cores.perigo} style={estilos.texto}>{mensagemDeErro}</Texto> : null}
    </View>
  );
}

function dicaNaWeb(no: unknown, dica: string | undefined) {
  if (Platform.OS !== 'web' || !no || typeof (no as HTMLElement).setAttribute !== 'function') return;
  if (dica) (no as HTMLElement).setAttribute('title', dica);
  else (no as HTMLElement).removeAttribute('title');
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75), rowGap: 0, minHeight: 28, flexShrink: 1 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  texto: { flexShrink: 1 },
});
