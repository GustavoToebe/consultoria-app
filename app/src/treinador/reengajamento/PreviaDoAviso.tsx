import { Bell } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { NOME_DO_PRODUTO } from '../../dominio/produto';
import { NOME_DA_PREVIA, textoDaPrevia } from '../../dominio/reengajamento';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';

/** Título fixo do push (espelho de `TipoDePush.REENGAJAMENTO` da API); só o corpo vem da configuração. */
const TITULO_DO_PUSH = 'Hora de voltar ao treino';

/**
 * "Como o aluno vê": o texto do aviso com os marcadores trocados (nome fictício e o nome da consultoria da sessão), numa
 * notificação de exemplo com o nome do app no topo e o título fixo do push, como o celular mostra. Nada é enviado. `style`:
 * quem a põe numa linha com outros cartões estica o cartão até a altura da linha.
 */
export function PreviaDoAviso({ texto, style }: { texto: string; style?: StyleProp<ViewStyle> }) {
  const { cores } = useTema();
  const { marca } = useSessao();
  const corpo = textoDaPrevia(texto.trim(), { primeiroNome: NOME_DA_PREVIA, consultoria: marca?.nome ?? 'sua consultoria' });
  return (
    <Cartao titulo="Como o aluno vê" descricao={`Exemplo com o nome ${NOME_DA_PREVIA}. Nada é enviado daqui.`} style={style}>
      <View testID="previa-do-aviso" style={[estilos.notificacao, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <View style={[estilos.icone, { backgroundColor: cores.superficie3 }]} aria-hidden>
          <Bell size={18} color={cores.textoSuave} />
        </View>
        <View style={estilos.textos}>
          <View style={estilos.topo}>
            <Texto variante="pequeno" cor={cores.texto} style={estilos.app}>{NOME_DO_PRODUTO}</Texto>
            <Texto variante="pequeno">agora</Texto>
          </View>
          <Texto cor={cores.texto} style={estilos.titulo}>{TITULO_DO_PUSH}</Texto>
          {corpo
            ? <Texto cor={cores.texto}>{corpo}</Texto>
            : <Texto variante="suave">Escreva o texto do aviso para ver a prévia.</Texto>}
        </View>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  notificacao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE + 4 },
  icone: { width: 36, height: 36, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  topo: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1) },
  app: { fontFamily: fontes.medio },
  titulo: { fontFamily: fontes.semi },
});
