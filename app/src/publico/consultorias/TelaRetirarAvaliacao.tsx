import { useRef, useState } from 'react';
import { Platform, View, type TextInput } from 'react-native';

import { pedirLinkDeRetirada, retirarPeloLink } from '../../api/paginaDaConsultoria';
import { codigoDoFragmento } from '../../dominio/linkDeConvite';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useSemFragmentoNoEndereco } from '../../ui/useSemFragmentoNoEndereco';

/**
 * Retirar a avaliação sem entrar no app (`/retirar-avaliacao#codigo=...`). O token está no fragmento, sai do endereço ao abrir, vive
 * só na memória e vai à API no corpo. Abrir a página não apaga nada: só o botão. Sem token (ou com um que não vale), pede o link
 * por e-mail, e a resposta é a mesma exista a conta ou não.
 */
export default function TelaRetirarAvaliacao() {
  // Lido antes do `useSemFragmentoNoEndereco`, que limpa o endereço.
  const [codigo] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? codigoDoFragmento(window.location.hash) : ''));
  useSemFragmentoNoEndereco();
  const [pedirOutro, setPedirOutro] = useState(!codigo);
  return (
    <TelaPublica titulo="Retirar avaliação">
      {pedirOutro ? <PedirLink /> : <Confirmar codigo={codigo} aoPedirOutro={() => setPedirOutro(true)} />}
      <LinksDosTermos />
    </TelaPublica>
  );
}

function Confirmar({ codigo, aoPedirOutro }: { codigo: string; aoPedirOutro: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [retirada, setRetirada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const retirar = () => {
    setEnviando(true);
    setErro(null);
    retirarPeloLink(codigo).then(() => setRetirada(true), (e: unknown) => setErro(textoDoErro(e))).finally(() => setEnviando(false));
  };
  if (retirada) {
    return (
      <Cartao>
        <View accessibilityLiveRegion="polite"><Texto>Avaliação retirada. Ela saiu da página e foi apagada.</Texto></View>
      </Cartao>
    );
  }
  return (
    <Cartao>
      <Texto>A nota, o texto e as imagens de antes e depois feitas com as suas fotos são apagados na hora. Quem já viu ou salvou uma imagem pode continuar com a cópia.</Texto>
      {erro ? <MensagemErro texto={erro} /> : null}
      <BotaoPublico rotulo="Retirar a minha avaliação" carregando={enviando} aoTocar={retirar} />
      {erro ? <BotaoPublico rotulo="Pedir outro link" aoTocar={aoPedirOutro} /> : null}
    </Cartao>
  );
}

function PedirLink() {
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resposta, setResposta] = useState<string | null>(null);
  const ref = useRef<TextInput>(null);
  const enviar = () => {
    if (enviando) return;
    if (!email.trim()) {
      setErro('Informe o e-mail.');
      ref.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    pedirLinkDeRetirada(email.trim()).then((r) => setResposta(r.mensagem), (e: unknown) => setErro(textoDoErro(e)))
      .finally(() => setEnviando(false));
  };
  if (resposta) {
    return (
      <Cartao>
        <View accessibilityLiveRegion="polite">
          <Texto>{resposta}</Texto>
          <Texto variante="suave">Se você ainda entra no app, retire em Conta, Página da consultoria.</Texto>
        </View>
      </Cartao>
    );
  }
  return (
    <Cartao>
      <Texto>Para quem avaliou a consultoria e não entra mais no app. Mandamos o link de retirada para o e-mail que você usava para entrar.</Texto>
      <Campo ref={ref} rotulo="E-mail de acesso" valor={email} aoMudar={(v) => { setEmail(v); setErro(null); }} erro={erro} autoCapitalize="none" autoComplete="email"
        keyboardType="email-address" inputMode="email" textContentType="emailAddress" maxLength={254} onSubmitEditing={enviar} returnKeyType="send" />
      <BotaoPublico rotulo="Enviar link" carregando={enviando} aoTocar={enviar} />
    </Cartao>
  );
}
