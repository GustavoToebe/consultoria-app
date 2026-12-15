import { Redirect } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View, type TextInput } from 'react-native';

import { cadastrarTreinador } from '../api/rotas';
import {
  CONTATOS_DO_CADASTRO, errosDoPedido, TEXTO_CADASTRO_AOS_POUCOS, TEXTO_NAO_CHEGOU, TEXTO_REENVIADO, textoDoEnvio, textoFixoDoPedido,
  TITULO_CADASTRO_AOS_POUCOS,
} from '../dominio/cadastroDeTreinador';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../dominio/verificacaoHumana';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { Cartao } from '../ui/Cartao';
import { useAviso } from '../ui/Aviso';
import { Alerta, Carregando, MensagemErro } from '../ui/Estados';
import { focarPrimeiroComErro, separarErros, textoDoErro } from '../ui/erros';
import { IconeWhatsApp } from '../ui/IconeWhatsApp';
import { LinkTexto } from '../ui/LinkTexto';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';
import { Texto } from '../ui/Texto';
import { useVerificacaoHumana } from '../ui/useVerificacaoHumana';
import { VerificacaoHumana } from '../ui/VerificacaoHumana';

/**
 * Cadastro de treinador, primeiro passo: nome da consultoria, nome e e-mail, sem senha. A API responde igual exista o e-mail
 * ou não e manda o link `/cadastro-confirmar#codigo=...`; a conta (com as receitas padrão) nasce só na confirmação. Depois do
 * envio a tela diz para abrir o e-mail e oferece reenviar (o pedido novo invalida o link anterior) ou corrigir o e-mail.
 * Com o cadastro fechado (ou a configuração que não chegou), um convite pelo WhatsApp no lugar do formulário.
 */
export default function Cadastro() {
  const sessao = useSessao();
  const verificacao = useVerificacaoHumana();
  const [dados, setDados] = useState({ nomeConsultoria: '', nome: '', email: '' });
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  // E-mail para o qual o último pedido foi aceito: com ele a tela passa ao estado "Confira seu e-mail".
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [reenviado, setReenviado] = useState(false);
  const refConsultoria = useRef<TextInput>(null);
  const refNome = useRef<TextInput>(null);
  const refEmail = useRef<TextInput>(null);

  if (sessao.situacao === 'autenticado') {
    return <Redirect href="/" />;
  }
  if (verificacao.carregando) {
    return <TelaPublica titulo={TITULO_CADASTRO_AOS_POUCOS}><Carregando /></TelaPublica>;
  }
  if (!verificacao.cadastroAberto) {
    return <ConviteDoCadastro />;
  }

  const mudar = (campo: keyof typeof dados) => (valor: string) => setDados((d) => ({ ...d, [campo]: valor }));
  // Erro do campo fica embaixo dele e o foco vai ao primeiro (C6, como nos convites); o alerta só para o resto.
  const refs = [['nomeConsultoria', refConsultoria], ['nome', refNome], ['email', refEmail]] as const;
  const mostrar = (locais: Record<string, string>, geral: string | null) => {
    setCampos(locais);
    setErro(geral);
    focarPrimeiroComErro(locais, refs);
  };

  // `tokenQueChegou`: o envio esperou o token (toque antes de ele chegar) e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    const reenvio = enviadoPara !== null;
    const locais = errosDoPedido(dados);
    if (Object.keys(locais).length) {
      mostrar(locais, null);
      return;
    }
    if (enviando) return;
    const token = tokenQueChegou ?? verificacao.token;
    // Sem o token ainda (o quadro quase nunca aparece): o botão carrega e o envio sai quando ele chegar.
    if (verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    setCampos({});
    setEnviando(true);
    setErro(null);
    setReenviado(false);
    let falha: unknown;
    try {
      const email = dados.email.trim();
      await cadastrarTreinador({
        nomeConsultoria: dados.nomeConsultoria.trim(),
        nome: dados.nome.trim(),
        email,
        turnstileToken: token ?? undefined,
      });
      setEnviadoPara(email);
      setReenviado(reenvio);
    } catch (e) {
      falha = e;
      const separados = separarErros(e, refs.map(([c]) => c), textoFixoDoPedido(e) ?? mensagemDaVerificacao(e) ?? textoDoErro(e));
      // No reenvio os campos não estão na tela: tudo vai ao alerta.
      if (reenvio) setErro([...Object.values(separados.campos), separados.geral].filter(Boolean).join(' '));
      else mostrar(separados.campos, separados.geral);
    } finally {
      setEnviando(false);
      // Token de uso único: gasto com a tentativa (sucesso ou erro).
      verificacao.depoisDoEnvio(falha);
    }
  };

  const corrigirEmail = () => {
    setEnviadoPara(null);
    setReenviado(false);
    setErro(null);
    setTimeout(() => refEmail.current?.focus(), 0);
  };

  const widget = verificacao.exigida ? (
    <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave} aoReconferir={verificacao.reconferir}
      aoFalhar={verificacao.aoFalhar} />
  ) : null;

  if (enviadoPara !== null) {
    return (
      // O pedido é "enviado" para qualquer e-mail: a tela nunca diz se ele já tem conta.
      <TelaPublica titulo="Confira seu e-mail">
        <Cartao>
          <View accessibilityLiveRegion="polite" style={estilos.textos}>
            <Texto>{textoDoEnvio(enviadoPara)}</Texto>
            <Texto variante="suave">{TEXTO_NAO_CHEGOU}</Texto>
          </View>
          {reenviado ? <Alerta tom="sucesso" texto={TEXTO_REENVIADO} /> : null}
          {erro ? <MensagemErro texto={erro} /> : null}
          {widget}
          <Botao rotulo="Reenviar o link" tipo="secundario" aoTocar={() => void enviar()} cheio
            carregando={enviando || verificacao.esperandoToken} desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
          <Botao rotulo="Corrigir o e-mail" tipo="fantasma" aoTocar={corrigirEmail} cheio />
        </Cartao>
        <View style={estilos.links}>
          <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
        </View>
      </TelaPublica>
    );
  }

  return (
    <TelaPublica titulo="Criar conta de treinador" subtitulo="Sua consultoria nasce com receitas de séries, semanas de treino e dieta prontas para editar.">
      <Cartao>
        <Campo ref={refConsultoria} rotulo="Nome da consultoria" valor={dados.nomeConsultoria} aoMudar={mudar('nomeConsultoria')}
          erro={campos.nomeConsultoria} maxLength={120} autoComplete="organization" />
        <Campo ref={refNome} rotulo="Seu nome" valor={dados.nome} aoMudar={mudar('nome')} erro={campos.nome} maxLength={120}
          autoComplete="name" />
        <Campo ref={refEmail} rotulo="E-mail" valor={dados.email} aoMudar={mudar('email')} erro={campos.email} autoCapitalize="none" autoCorrect={false}
          keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="emailAddress" maxLength={254}
          ajuda="Enviaremos um link para você criar a senha." onSubmitEditing={() => void enviar()} returnKeyType="send" />
        {erro ? <MensagemErro texto={erro} /> : null}
        {widget}
        <BotaoPublico rotulo="Enviar link de confirmação" aoTocar={() => void enviar()} carregando={enviando || verificacao.esperandoToken}
          desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
      </Cartao>
      <View style={estilos.links}>
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

/** Cadastro fechado: os WhatsApps dos cofundadores com a mensagem pronta, abertos fora do app, e o "Já tenho conta". */
function ConviteDoCadastro() {
  const { avisar } = useAviso();
  return (
    <TelaPublica titulo={TITULO_CADASTRO_AOS_POUCOS} subtitulo={TEXTO_CADASTRO_AOS_POUCOS}>
      <Cartao>
        {CONTATOS_DO_CADASTRO.map((c) => (
          <Botao key={c.rotulo} rotulo={c.rotulo} rotuloAcessivel={`${c.rotulo} pelo WhatsApp`} tipo="secundario" Icone={IconeWhatsApp} cheio
            aoTocar={() => void Linking.openURL(c.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />
        ))}
      </Cartao>
      <View style={estilos.links}>
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  textos: { gap: espaco(1) },
  links: { alignItems: 'center', marginTop: espaco(1) },
});
