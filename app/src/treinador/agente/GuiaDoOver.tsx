import { Link, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BOTOES_DO_OVER, PASSOS_DA_MUDANCA, PASSOS_DO_OVER } from '../../ajuda/conteudo';
import { botoesDoGuia, podePedirMudanca } from '../../dominio/agente';
import { deixarParaONavegador, type CliqueDoNavegador } from '../../dominio/cliqueDeLink';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { useAgente, useTamanhoDaConversa } from './agente';
import { ICONES_DOS_BOTOES, LIMITES } from './icones';
import { useIrPara } from './useIrPara';

const NA_AJUDA = '/treinador/ajuda?secao=assistente-de-ia' as Href;

/** O "Como usar", no lugar da conversa. As frases são as da Ajuda (`ajuda/conteudo.ts`): os dois não se contradizem. */
export function GuiaDoOver() {
  const { modo } = useAgente()!;
  const { cores } = useTema();
  const { pode } = useSessao();
  const { temTamanho, expandida } = useTamanhoDaConversa();
  const irPara = useIrPara();
  const abrirAjuda = (e: CliqueDoNavegador & { preventDefault?: () => void }) => {
    if (deixarParaONavegador(e)) return;
    e.preventDefault?.();
    irPara(NA_AJUDA);
  };
  const botoes = botoesDoGuia(modo, temTamanho, expandida).map((b): ItemComIcone => ({ icone: ICONES_DOS_BOTOES[b], nome: BOTOES_DO_OVER[b].titulo, texto: BOTOES_DO_OVER[b].frase }));
  return (
    <View testID="guia-do-over" style={estilos.guia}>
      <ListaComIcones compacta titulo="Em 3 passos" itens={PASSOS_DO_OVER.map((texto, i) => ({ numero: i + 1, texto }))} />
      {podePedirMudanca(pode) ? <ListaComIcones compacta titulo="Mudar o treino ou a dieta" itens={PASSOS_DA_MUDANCA.map((texto, i) => ({ numero: i + 1, texto }))} /> : null}
      <ListaComIcones compacta titulo="Para que serve cada botão" itens={botoes} />
      <ListaComIcones compacta titulo="O que ele não faz" itens={LIMITES} />
      <Link href={NA_AJUDA} accessibilityRole="link" onPress={abrirAjuda} style={estilos.link}>
        <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Ver na Ajuda</Texto>
      </Link>
    </View>
  );
}

const estilos = StyleSheet.create({
  guia: { gap: espaco(3) },
  link: { alignSelf: 'flex-start', minHeight: ALVO_TOQUE, paddingVertical: 11 },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
