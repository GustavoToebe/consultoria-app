import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { textoDoErro } from '../../../ui/erros';
import { MensagemErro } from '../../../ui/Estados';
import { Texto } from '../../../ui/Texto';

/** O que a leitura pela IA devolve ao "Trazer pronto": o conteúdo para conferir e o que custou. */
export interface LeituraComAssistente<L> {
  lido: L;
  creditos: number;
}

/** O convite para o assistente ler o texto: diz antes que gasta créditos e para onde o texto vai; só o toque envia. */
export function OfertaDoAssistente({ explicacao, lendo, erro, aoInterpretar }: {
  explicacao: string;
  lendo: boolean;
  erro: unknown;
  aoInterpretar: () => void;
}) {
  const { cores } = useTema();
  return (
    <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <Texto>{explicacao}</Texto>
      <Texto variante="pequeno">Gasta créditos de IA e envia o texto ao provedor de IA: tire nomes, contatos e documentos. Nada é gravado sem você conferir.</Texto>
      <Botao rotulo="Interpretar com o assistente" tipo="secundario" Icone={Sparkles} carregando={lendo} aoTocar={aoInterpretar} />
      <View aria-live="polite" accessibilityLiveRegion="polite">
        {lendo ? <Texto variante="suave">Interpretando o texto… Pode levar até um minuto e meio.</Texto> : null}
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { alignItems: 'flex-start', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
});
