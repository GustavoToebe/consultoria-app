import { CircleDollarSign } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { resumoDaConta } from '../../api/assinatura';
import { WHATSAPP_DA_EQUIPE } from '../../dominio/cadastroDeTreinador';
import { pagarPermitidoNaPlataforma, plataformaDoApp } from '../../dominio/financeiro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { BotaoDoSuporte, EscolhaDePlano } from './EscolhaDePlano';

export const CONTRATAR_E_PAGAR_NO_APP = process.env.EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP === 'true';

export function BotaoWhatsAppDaConta({ rotulo }: { rotulo: string }) {
  const { avisar } = useAviso();
  return <Botao rotulo={rotulo} tipo="secundario" Icone={IconeWhatsApp}
    aoTocar={() => void Linking.openURL(`https://wa.me/${WHATSAPP_DA_EQUIPE}`)
      .catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />;
}

/** "Escolha um plano" pelo WhatsApp. No celular com a chave de pagamento desligada (regra das lojas), só o suporte. */
export function CartaoAssinar() {
  const { pagarNoIos, pagarNoAndroid } = useSessao();
  const { cores } = useTema();
  const aqui = pagarPermitidoNaPlataforma(plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid });
  const resumo = useCarregar(aqui ? 'resumo-da-conta' : null, () => resumoDaConta());
  if (!aqui) {
    return (
      <Cartao titulo="Fale com o suporte">
        <Texto variante="suave">Para continuar usando o Overtraining, fale com o suporte.</Texto>
        <LinhaDeAcoes><BotaoDoSuporte /></LinhaDeAcoes>
      </Cartao>
    );
  }
  return (
    <Cartao titulo="Escolha um plano">
      <EscolhaDePlano resumo={resumo.dados ?? null} />
      <View style={estilos.aviso}>
        <CircleDollarSign size={16} color={cores.textoSuave} aria-hidden />
        <Texto variante="pequeno" cor="suave" style={estilos.texto}>
          Hoje não há cobrança por aluno. Isso muda quando o Overtraining Pay ficar pronto.
        </Texto>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flex: 1 },
});
