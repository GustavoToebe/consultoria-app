import { Bell } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { contagemParaTela, rotuloDoContador } from '../dominio/notificacoes';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useSino } from './sino';

/** "Notificações" sem nada por ler; com, o número em palavras ("3 notificações não lidas") ou, só com novidade do app, o que o ponto diz. */
export const nomeDoSino = (total: number, temNovidade = false) =>
  (total > 0 ? rotuloDoContador(total) : temNovidade ? 'Notificações, novidade do app não lida' : 'Notificações');

/**
 * O número no canto do sino: neutro (o número nunca é cor de marca nem de situação), a pílula da seleção neutra
 * (`superficie3` com o contorno forte) para se destacar do ícone sem pintar. Sem número e com novidade do app por ver, só um
 * ponto na cor de ação (o "Não vista" das Novidades). Decorativo: o nome do botão diz o mesmo.
 */
function ContadorDoSino({ total, temNovidade }: { total: number; temNovidade: boolean }) {
  const { cores } = useTema();
  const texto = contagemParaTela(total);
  if (!texto) return temNovidade ? <View aria-hidden testID="ponto-do-sino" style={[estilos.ponto, { backgroundColor: cores.acao, borderColor: cores.superficie }]} /> : null;
  return (
    <View aria-hidden testID="contador-do-sino" style={[estilos.contador, { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo }]}>
      <Texto numerico style={[estilos.textoDoContador, { color: cores.texto }]}>{texto}</Texto>
    </View>
  );
}

/**
 * O sino no topo da tela: no treinador, no canto de cima à direita de todo `ui/Cabecalho` e da ficha (`ContextoDoTopo`,
 * dado pelo layout); no aluno, só no cabeçalho do Início. Alvo de 44 com a moldura dos botões de ícone (`IconeBotao moldura`).
 */
export function SinoDoCabecalho() {
  const sino = useSino();
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={nomeDoSino(sino.total, sino.temNovidade)} onPress={sino.abrir} style={estilos.alvo}>
      {(estado) => (
        <View style={[estilos.moldura, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobreNaFaixa : cores.superficie }]}>
          <View>
            <Bell size={20} color={cores.texto} strokeWidth={2} />
            <ContadorDoSino total={sino.total} temNovidade={sino.temNovidade} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // Sempre numa caixa do tamanho do ícone (20): encosta no canto de cima à direita dele e cresce com "99+" para a direita.
  contador: {
    position: 'absolute', top: -8, left: 10, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  ponto: { position: 'absolute', top: -3, right: -3, width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
  textoDoContador: { fontFamily: fontes.semi, fontSize: 11, lineHeight: 14 },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  moldura: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
