import { useRef, useState } from 'react';
import { Platform, View, type TextInput } from 'react-native';

import { consultarLinkDeRetirada, pedirLinkDeRetirada, retirarPeloLink, type OQueRetirar } from '../../api/paginaDaConsultoria';
import { codigoDoFragmento } from '../../dominio/linkDeConvite';
import { ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../../dominio/verificacaoHumana';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useSemFragmentoNoEndereco } from '../../ui/useSemFragmentoNoEndereco';
import { useVerificacaoHumana } from '../../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../../ui/VerificacaoHumana';

/**
 * Retirar a avaliação, as fotos de antes e depois ou as duas sem entrar no app (`/retirar-avaliacao#codigo=...`). O token está no
 * fragmento, sai do endereço ao abrir, vive só na memória e vai à API no corpo. Abrir a página só consulta o que há; apagar, só no
 * botão. Sem token (ou com um que não vale), pede o link por e-mail, e a resposta é a mesma exista a conta ou não.
 */
export default function TelaRetirarAvaliacao() {
  // Lido antes do `useSemFragmentoNoEndereco`, que limpa o endereço.
  const [codigo] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? codigoDoFragmento(window.location.hash) : ''));
  useSemFragmentoNoEndereco();
  const [pedirOutro, setPedirOutro] = useState(!codigo);
  return (
    <TelaPublica titulo="Retirar avaliação ou fotos">
      {pedirOutro ? <PedirLink /> : <Confirmar codigo={codigo} aoPedirOutro={() => setPedirOutro(true)} />}
      <LinksDosTermos />
    </TelaPublica>
  );
}

const RETIRADA: Record<'avaliacao' | 'fotos' | 'duas', string> = {
  avaliacao: 'Avaliação retirada. Ela saiu da página e foi apagada.',
  fotos: 'Fotos retiradas. Elas saíram da página e as imagens foram apagadas.',
  duas: 'Avaliação e fotos retiradas. Elas saíram da página e foram apagadas.',
};

function Confirmar({ codigo, aoPedirOutro }: { codigo: string; aoPedirOutro: () => void }) {
  // O token não entra na chave.
  const carga = useCarregar('retirada-pelo-link', () => consultarLinkDeRetirada(codigo));
  const [marcadas, setMarcadas] = useState<OQueRetirar>({ avaliacao: false, fotos: false });
  const [enviando, setEnviando] = useState(false);
  const [retirada, setRetirada] = useState<keyof typeof RETIRADA | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const tem = carga.dados;

  if (retirada) {
    return (
      <Cartao>
        <View accessibilityLiveRegion="polite"><Texto>{RETIRADA[retirada]}</Texto></View>
      </Cartao>
    );
  }
  if (carga.erro) {
    return (
      <Cartao>
        <MensagemErro texto={textoDoErro(carga.erro)} />
        <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={carga.recarregar} />
        <BotaoPublico rotulo="Pedir outro link" aoTocar={aoPedirOutro} />
      </Cartao>
    );
  }
  if (!tem) return <Esqueleto texto="Conferindo o link" />;

  const asDuas = tem.avaliacao && tem.fotos;
  // Com uma só, não há o que escolher.
  const escolha = asDuas ? marcadas : tem;
  const rotulo = asDuas ? 'Retirar o que marquei' : tem.fotos ? 'Retirar as minhas fotos' : 'Retirar a minha avaliação';
  const retirar = () => {
    setEnviando(true);
    setErro(null);
    retirarPeloLink(codigo, escolha)
      .then(() => setRetirada(escolha.avaliacao && escolha.fotos ? 'duas' : escolha.fotos ? 'fotos' : 'avaliacao'),
        (e: unknown) => setErro(textoDoErro(e)))
      .finally(() => setEnviando(false));
  };
  return (
    <Cartao>
      <Texto>Nada foi retirado ainda. O que você confirmar é apagado na hora e sai da página pública.{tem.fotos ? ' Quem já viu ou salvou uma imagem pode continuar com a cópia.' : ''}</Texto>
      {asDuas ? (
        <>
          <CaixaSelecao rotulo="A minha avaliação (nota e texto)" marcado={marcadas.avaliacao} aoMudar={(v) => setMarcadas((m) => ({ ...m, avaliacao: v }))} />
          <CaixaSelecao rotulo="As minhas fotos de antes e depois (a autorização e as imagens)" marcado={marcadas.fotos} aoMudar={(v) => setMarcadas((m) => ({ ...m, fotos: v }))} />
          <Texto variante="suave">Este link vale para uma confirmação. Se retirar só uma das duas e depois quiser a outra, peça outro link.</Texto>
        </>
      ) : null}
      {erro ? <MensagemErro texto={erro} /> : null}
      <BotaoPublico rotulo={rotulo} carregando={enviando} aoTocar={retirar} desabilitado={!escolha.avaliacao && !escolha.fotos}
        motivo="Marque o que retirar." />
      {erro ? <BotaoPublico rotulo="Pedir outro link" aoTocar={aoPedirOutro} /> : null}
    </Cartao>
  );
}

function PedirLink() {
  const verificacao = useVerificacaoHumana();
  const [email, setEmail] = useState('');
  const [erroDoCampo, setErroDoCampo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resposta, setResposta] = useState<string | null>(null);
  const ref = useRef<TextInput>(null);
  // `tokenQueChegou`: o envio esperou o token da verificação e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    if (enviando) return;
    if (!email.trim()) {
      setErroDoCampo('Informe o e-mail.');
      ref.current?.focus();
      return;
    }
    const token = tokenQueChegou ?? verificacao.token;
    if (verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    setEnviando(true);
    setErro(null);
    let falha: unknown;
    try {
      setResposta((await pedirLinkDeRetirada(email.trim(), token ?? undefined)).mensagem);
    } catch (e) {
      falha = e;
      setErro(mensagemDaVerificacao(e) ?? textoDoErro(e));
    } finally {
      setEnviando(false);
      verificacao.depoisDoEnvio(falha);
    }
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
      <Texto>Para quem avaliou a consultoria ou autorizou fotos e não entra mais no app. Mandamos o link de retirada para o e-mail que você usava para entrar.</Texto>
      <Campo ref={ref} rotulo="E-mail de acesso" valor={email} aoMudar={(v) => { setEmail(v); setErroDoCampo(null); }} erro={erroDoCampo} autoCapitalize="none" autoComplete="email"
        keyboardType="email-address" inputMode="email" textContentType="emailAddress" maxLength={254} onSubmitEditing={() => void enviar()} returnKeyType="send" />
      {verificacao.exigida ? (
        <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave}
          aoReconferir={verificacao.reconferir} aoFalhar={verificacao.aoFalhar} />
      ) : null}
      {erro ? <MensagemErro texto={erro} /> : null}
      <BotaoPublico rotulo="Enviar link" carregando={enviando || verificacao.esperandoToken} aoTocar={() => void enviar()}
        desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
    </Cartao>
  );
}
