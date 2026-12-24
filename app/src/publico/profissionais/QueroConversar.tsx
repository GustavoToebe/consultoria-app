import { useState } from 'react';
import { View } from 'react-native';

import { queroConversar } from '../../api/profissionais';
import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { errosDoContato } from '../../dominio/profissionais';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../../dominio/verificacaoHumana';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { Cartao } from '../../ui/Cartao';
import { separarErros, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { BotaoPublico } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useVerificacaoHumana } from '../../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../../ui/VerificacaoHumana';

/**
 * "Quero conversar": a pessoa autoriza o envio do nome e do WhatsApp à consultoria e só então recebe o número do profissional.
 * O WhatsApp abre por um toque dela (fora do app, sem credencial nenhuma); o app não envia mensagem.
 */
export function QueroConversar({ codigo, consentimento, nomeDoProfissional }: { codigo: string; consentimento: string; nomeDoProfissional: string }) {
  const verificacao = useVerificacaoHumana();
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [ciencia, setCiencia] = useState(false);
  const [erros, setErros] = useState<ReturnType<typeof errosDoContato>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recebido, setRecebido] = useState<{ mensagem: string; whatsapp: string | null } | null>(null);
  const [naoAbriu, setNaoAbriu] = useState(false);

  // Mexer no campo tira o aviso dele, como na anamnese pública.
  const mudar = <T,>(campo: keyof typeof erros, aplicar: (v: T) => void) => (v: T) => {
    aplicar(v);
    setErros((atuais) => ({ ...atuais, [campo]: undefined }));
  };

  // `tokenQueChegou`: o envio esperou o token da verificação e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    if (enviando) return;
    const locais = errosDoContato(nome, whatsapp, ciencia);
    setErros(locais);
    setErro(null);
    if (Object.keys(locais).length > 0) return;
    const token = tokenQueChegou ?? verificacao.token;
    if (verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    setEnviando(true);
    let falha: unknown;
    try {
      setRecebido(await queroConversar(codigo, {
        nome: nome.trim(), whatsapp, ciencia, textoConsentimento: consentimento, turnstileToken: token ?? undefined,
      }));
    } catch (e) {
      falha = e;
      const separados = separarErros(e, ['nome', 'whatsapp'], mensagemDaVerificacao(e) ?? textoDoErro(e));
      setErros(separados.campos);
      setErro(separados.geral);
    } finally {
      setEnviando(false);
      verificacao.depoisDoEnvio(falha);
    }
  };

  if (recebido) {
    const link = linkDoWhatsApp(recebido.whatsapp);
    return (
      <Cartao titulo="Contato enviado">
        <View accessibilityLiveRegion="polite">
          <Texto>{recebido.mensagem}</Texto>
        </View>
        {link ? (
          <>
            <Texto variante="suave">{`Se preferir, chame ${nomeDoProfissional} agora no WhatsApp.`}</Texto>
            <BotaoPublico rotulo="Abrir WhatsApp" aoTocar={() => void abrirLinkExterno(link).then((abriu) => setNaoAbriu(!abriu))} />
            {naoAbriu ? <MensagemErro texto={`Não foi possível abrir o WhatsApp. O número é ${recebido.whatsapp}.`} /> : null}
          </>
        ) : null}
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Quero conversar">
      <Campo rotulo="Seu nome" valor={nome} aoMudar={mudar('nome', setNome)} erro={erros.nome ?? null} maxLength={120} autoComplete="name" textContentType="name" />
      <CampoDeTelefone rotulo="Seu WhatsApp" valor={whatsapp} aoMudar={mudar('whatsapp', setWhatsapp)} erro={erros.whatsapp ?? null} />
      <View>
        <CaixaSelecao rotulo={consentimento} marcado={ciencia} aoMudar={mudar('ciencia', setCiencia)} />
        {erros.ciencia ? <MensagemDeErro erro={erros.ciencia} /> : null}
      </View>
      {erro ? <MensagemErro texto={erro} /> : null}
      {verificacao.exigida ? (
        <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave}
          aoReconferir={verificacao.reconferir} aoFalhar={verificacao.aoFalhar} />
      ) : null}
      <BotaoPublico rotulo="Quero conversar" aoTocar={() => void enviar()} carregando={enviando || verificacao.esperandoToken}
        desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
    </Cartao>
  );
}
