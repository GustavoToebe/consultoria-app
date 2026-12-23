import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { contatoDoAcessoPausado } from '../../dominio/contatoDaConsultoria';
import { avisoSemEmail } from '../../dominio/emailDeEntrada';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { useEmPrevia } from '../../ui/emPrevia';
import { IconeBotao } from '../../ui/IconeBotao';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { abrirEmailDaConsultoria } from './abrirEmailDaConsultoria';

/**
 * Contato da tela de acesso pausado (30/11): "Falar com meu treinador" abre o WhatsApp da consultoria fora do app, sem token,
 * com a mensagem pronta (`contatoDoAcessoPausado`); sem WhatsApp, o e-mail de contato como link `mailto:` e "Copiar e-mail";
 * sem nenhum dos dois, nada. Falhas de abrir e de copiar viram aviso, como na Conta e nos Dados do aluno. `mensagem` traz o mês
 * das vencidas (`mensagemDoAcessoPausado`); `principal` faz do WhatsApp a ação principal da tela (sem link de pagamento, 21/12).
 */
export function ContatoDoAcessoPausado({ whatsapp, email, mensagem, principal }: {
  whatsapp: string | null | undefined; email: string | null | undefined; mensagem?: string; principal?: boolean;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const emPrevia = useEmPrevia();
  const contato = contatoDoAcessoPausado(whatsapp, email, mensagem);
  if (!contato) return null;
  if (contato.tipo === 'whatsapp') {
    return (
      <LinhaDeAcoes alinhar="inicio">
        <Botao rotulo="Falar com meu treinador" rotuloAcessivel="Falar com meu treinador pelo WhatsApp"
          tipo={principal ? 'primario' : 'secundario'} cheio={principal || undefined} Icone={IconeWhatsApp}
          aoTocar={() => { if (!emPrevia) void Linking.openURL(contato.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); }} />
      </LinhaDeAcoes>
    );
  }
  const copiar = () => {
    void Clipboard.setStringAsync(contato.email).then((ok) => ok !== false, () => false)
      .then((ok) => avisar(ok ? 'E-mail copiado.' : 'Não foi possível copiar. Selecione e copie à mão.', ok ? 'sucesso' : 'perigo'));
  };
  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo">E-mail do seu treinador</Texto>
      <View style={estilos.linha}>
        <Pressable accessibilityRole="link" accessibilityLabel={`Escrever para ${contato.email}`} style={estilos.alvo}
          onPress={() => void abrirEmailDaConsultoria(contato.link).then((ok) => { if (!ok) avisar(avisoSemEmail(contato.email), 'perigo'); })}>
          <Texto selectable style={[estilos.email, { color: cores.texto }]}>{contato.email}</Texto>
        </Pressable>
        <IconeBotao Icone={Copy} moldura compacto rotulo="Copiar e-mail do seu treinador" aoTocar={copiar} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.25) },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(0.5) },
  alvo: { minHeight: ALVO_TOQUE, justifyContent: 'center', flexShrink: 1 },
  email: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
