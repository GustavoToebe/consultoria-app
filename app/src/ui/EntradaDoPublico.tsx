import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { bloqueioDaUltimaRenovacao, ErroApi, esquecerBloqueioDaRenovacao, retryAfterDe } from '../api/cliente';
import { configuracaoPublica, solicitarCodigoDeAcesso } from '../api/rotas';
import type { ContaDaEscolha, EscolhaDeConta, Papel } from '../api/tipos';
import { avisoDeEntradaErrada, TEXTOS_DA_ENTRADA } from '../dominio/entradaPorPublico';
import { descricaoDaConta, escolhaVencida, TEXTO_ESCOLHA_VENCIDA } from '../dominio/escolhaDeConta';
import { normalizarCodigo, pedeCodigoMfa } from '../dominio/mfa';
import {
  AJUDA_DO_EMAIL_DE_ACESSO, avisoDoCodigoEnviado, codigoCompleto, erroDoCodigo, erroDoEmail, erroDoPedidoDoCodigo, normalizarCodigoOtp,
  normalizarEmailDeAcesso, oferecerCodigo, ROTULO_ENTRAR_COM_SENHA, rotuloDoPedirOutro, segundosParaPedirOutro, TAMANHO_DO_CODIGO,
  TEXTO_ATIVAR_CONVITE_COM_CODIGO, textoDoErroDoOtp, type ErroDoPedidoDoCodigo, type EtapaDoOtp,
} from '../dominio/otpAluno';
import { errosDaNovaSenha, pedeNovaSenha } from '../dominio/senhaProvisoria';
import { bloqueioDaEntrada, bloqueioDoTeste } from '../dominio/testeEncerrado';
import { mensagemDaVerificacao, MOTIVO_VERIFICACAO_FALHOU } from '../dominio/verificacaoHumana';
import { ehDesktop } from '../plataforma/ambiente';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Campo } from './Campo';
import { EntrarComo } from './EntrarComo';
import { CampoSenha } from './CampoSenha';
import { Cartao } from './Cartao';
import { Alerta, Carregando, MensagemErro } from './Estados';
import { errosPorCampo, focarPrimeiroComErro, separarErros, textoDoErro } from './erros';
import { FimDoTesteNaEntrada } from './FimDoTesteNaEntrada';
import { LinksDosTermos } from './LinksDosTermos';
import { LinkTexto } from './LinkTexto';
import { BotaoPublico, TelaPublica } from './TelaPublica';
import { UsuarioParaOGerenciador } from './TrocarSenha';
import { useCarregar } from './useCarregar';
import { useVerificacaoHumana } from './useVerificacaoHumana';
import { VerificacaoHumana } from './VerificacaoHumana';
import { DICA_DE_SPAM } from '../dominio/dicaDeSpam';

/**
 * Entrada de um público (`/aluno/entrar`, `/treinador/entrar`). O aluno entra por padrão com o código de 6 dígitos do e-mail
 * (04/12, D3 de `docs/planos/onboarding-otp-anamnese-04-12.md`), com "Entrar com senha" para quem criou senha; sem o envio de
 * e-mail ligado na plataforma (`otpEmailDisponivel`), ou sem conseguir ler a configuração, fica só o formulário de senha. O
 * treinador continua só com senha (e MFA). O e-mail digitado passa de um modo para o outro.
 */
export function EntradaDoPublico({ publico }: { publico: Papel }) {
  // shortcut: lê `GET /publico/configuracao` à parte (o `useVerificacaoHumana` guarda a dele e não expõe `otpEmailDisponivel`);
  // trocar pelo campo do hook quando ele o expuser.
  const config = useCarregar(publico === 'ALUNO' ? 'configuracao-publica-entrada' : null, () => configuracaoPublica());
  const [email, setEmail] = useState('');
  const [comSenha, setComSenha] = useState(false);
  // Consultoria bloqueada (403 `ACESSO_BLOQUEADO`): no login, no código ou na renovação que derrubou a sessão aberta.
  const [bloqueio, setBloqueio] = useState<unknown>(() => bloqueioDaUltimaRenovacao());
  // App aberto (ou recarregado) já nesta entrada: a recusa da renovação chega depois de a tela montar.
  const { situacao } = useSessao();
  const [situacaoVista, setSituacaoVista] = useState(situacao);
  if (situacaoVista !== situacao) {
    setSituacaoVista(situacao);
    if (situacao === 'anonimo') setBloqueio(bloqueioDaUltimaRenovacao());
  }
  const codigoLigado = publico === 'ALUNO' && oferecerCodigo(config.dados);
  const aoVoltar = () => { esquecerBloqueioDaRenovacao(); setBloqueio(null); };
  const fimDoTeste = bloqueioDoTeste(bloqueio);
  // Só na entrada quem já está com a sessão aberta vai para o início; no convite a tela precisa dizer o que houve.
  if (fimDoTeste) return situacao === 'autenticado' ? <Redirect href="/" /> : <FimDoTesteNaEntrada {...fimDoTeste} aoVoltar={aoVoltar} />;
  const mensagem = bloqueioDaEntrada(bloqueio, publico);
  if (mensagem) return <EntradaBloqueada mensagem={mensagem} aoVoltar={aoVoltar} />;
  if (publico === 'ALUNO' && !comSenha) {
    // Sem piscar o formulário de senha antes de saber: a configuração costuma vir do cache do navegador.
    if (config.carregando && !config.dados) return <AguardandoConfiguracao />;
    if (codigoLigado) return <EntradaPorCodigo email={email} aoMudarEmail={setEmail} aoUsarSenha={() => setComSenha(true)} aoBloquear={setBloqueio} />;
  }
  return <EntradaComSenha publico={publico} email={email} aoMudarEmail={setEmail} aoUsarCodigo={codigoLigado ? () => setComSenha(false) : undefined}
    aoBloquear={setBloqueio} />;
}

/**
 * A conta existe, mas a consultoria está bloqueada por outro motivo que não o fim do teste (`FimDoTesteNaEntrada`): um estado
 * próprio com a mensagem do servidor, no lugar do formulário, para não parecer senha errada. A equipe é orientada a falar com o
 * administrador; o aluno, com o treinador (nunca fala de cobrança com ele). "Entrar com outra conta" volta ao formulário.
 */
function EntradaBloqueada({ mensagem, aoVoltar }: { mensagem: string; aoVoltar: () => void }) {
  const sessao = useSessao();
  if (sessao.situacao === 'autenticado') return <Redirect href="/" />;
  return (
    <TelaPublica comFundo titulo="Acesso suspenso">
      <Cartao>
        <View accessibilityLiveRegion="polite" aria-live="polite">
          <Alerta tom="atencao" texto={mensagem} />
        </View>
        <BotaoPublico rotulo="Entrar com outra conta" aoTocar={aoVoltar} />
      </Cartao>
      <LinksDosTermos />
    </TelaPublica>
  );
}

/**
 * Formulário de entrar com senha (o de sempre): o mesmo para os dois públicos, só textos e links mudam. O público não vai à
 * API nem dá papel: depois do login a área abre pelo papel da conta, com um aviso se a entrada era a do outro público.
 * Símbolo e nome do produto: a marca do treinador só aparece depois do login.
 */
function EntradaComSenha({ publico, email, aoMudarEmail: setEmail, aoUsarCodigo, aoBloquear }: {
  publico: Papel; email: string; aoMudarEmail: (email: string) => void; aoUsarCodigo?: () => void; aoBloquear: (erro: unknown) => void;
}) {
  const sessao = useSessao();
  const { avisar } = useAviso();
  const verificacao = useVerificacaoHumana();
  const textos = TEXTOS_DA_ENTRADA[publico];
  const [senha, setSenha] = useState('');
  // Depois da senha, quem tem verificação em duas etapas informa o código do aplicativo (ou de recuperação).
  const [pedirCodigo, setPedirCodigo] = useState(false);
  const [codigo, setCodigo] = useState('');
  // Senha provisória do treinador: o login pede a senha nova do aluno. A provisória fica só neste estado (nunca armazenada).
  const [criarSenha, setCriarSenha] = useState(false);
  const [novaSenha, setNovaSenha] = useState('');
  const [repetida, setRepetida] = useState('');
  // Erro de cada campo (C6), pelos nomes da API (`fieldErrors`); o alerta fica só para o erro do servidor.
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // "Entrar como" (a senha bateu em mais de uma conta do e-mail): a escolha só vive aqui. `conta` é a escolhida que pediu
  // o código do MFA ou a senha nova; com ela, o envio termina a escolha em vez de repetir o login.
  const [escolha, setEscolha] = useState<EscolhaDeConta | null>(null);
  const [conta, setConta] = useState<ContaDaEscolha | null>(null);
  const voltouDaEscolha = useRef(false);
  // O estado só muda no próximo render: dois Enter seguidos passariam os dois. A trava é imediata.
  const travaDoEnvio = useRef(false);
  // O login foi feito nesta tela (não é quem já chegou logado): só então avisa da entrada errada.
  const entrouAqui = useRef(false);
  const refEmail = useRef<TextInput>(null);
  const refSenha = useRef<TextInput>(null);
  const refCodigo = useRef<TextInput>(null);
  const refNovaSenha = useRef<TextInput>(null);
  const refRepetida = useRef<TextInput>(null);
  // "Crie sua senha" e o código de verificação entram no lugar dos campos anteriores: o foco vai para o campo novo.
  useEffect(() => {
    if (criarSenha) refNovaSenha.current?.focus();
  }, [criarSenha]);
  useEffect(() => {
    if (pedirCodigo) refCodigo.current?.focus();
  }, [pedirCodigo]);
  useEffect(() => {
    if (escolha || !voltouDaEscolha.current) return;
    voltouDaEscolha.current = false;
    refSenha.current?.focus();
  }, [escolha]);
  const papelDaConta = sessao.situacao === 'autenticado' ? sessao.usuario?.papel : undefined;
  useEffect(() => {
    if (!papelDaConta || !entrouAqui.current) return;
    entrouAqui.current = false;
    if (ehDesktop() && papelDaConta === 'ALUNO') return;
    const aviso = avisoDeEntradaErrada(publico, papelDaConta);
    if (aviso) avisar(aviso);
  }, [papelDaConta, publico, avisar]);

  if (sessao.situacao === 'autenticado') {
    // O início abre a área pelo papel da conta (o do servidor), não pelo endereço desta entrada.
    return <Redirect href="/" />;
  }

  // Campos na tela em cada passo, na ordem do foco; erro da API num campo de fora (a senha provisória) vai ao alerta.
  const refs = criarSenha
    ? ([['novaSenha', refNovaSenha], ['repetida', refRepetida]] as const)
    : conta
      ? ([['codigoMfa', refCodigo]] as const)
      : ([['email', refEmail], ['senha', refSenha], ...(pedirCodigo ? [['codigoMfa', refCodigo] as const] : [])] as const);
  const mostrar = (locais: Record<string, string>, geral: string | null) => {
    setCampos(locais);
    setErro(geral);
    focarPrimeiroComErro(locais, refs);
  };

  // `tokenQueChegou`: o envio esperou o token (toque antes de ele chegar) e roda de novo com ele.
  const enviar = async (tokenQueChegou?: string) => {
    if (travaDoEnvio.current) return;
    const locais: Record<string, string> = {};
    if (criarSenha) {
      const nova = errosDaNovaSenha(novaSenha, repetida);
      if (nova.nova) locais.novaSenha = nova.nova;
      if (nova.repetida) locais.repetida = nova.repetida;
    } else {
      if (!conta && !email.trim()) locais.email = 'Informe o e-mail.';
      if (!conta && !senha) locais.senha = 'Informe a senha.';
      if (pedirCodigo && !codigo.trim()) locais.codigoMfa = 'Informe o código de verificação.';
    }
    if (Object.keys(locais).length) {
      mostrar(locais, null);
      return;
    }
    // Terminar a escolha não passa pela verificação humana: o token da escolha só existe depois do login que passou por ela.
    const daEscolha = escolha && conta ? { token: escolha.token, usuarioId: conta.usuarioId } : null;
    const token = tokenQueChegou ?? verificacao.token;
    // Sem o token ainda (o quadro quase nunca aparece): o botão carrega e o envio sai quando ele chegar.
    if (!daEscolha && verificacao.adiarSemToken(token, (t) => void enviar(t))) return;
    travaDoEnvio.current = true;
    setEnviando(true);
    setErro(null);
    setCampos({});
    let falha: unknown;
    // Marcado antes: a sessão pode virar "autenticado" (e o efeito do aviso rodar) antes de o `await` voltar. Quem escolheu a
    // conta no "Entrar como" já sabe qual área abre: sem o aviso da entrada errada.
    entrouAqui.current = !daEscolha;
    const codigoMfa = pedirCodigo ? normalizarCodigo(codigo) : undefined;
    try {
      if (daEscolha) {
        await sessao.escolherConta(daEscolha.token, daEscolha.usuarioId, codigoMfa, criarSenha ? novaSenha : undefined);
      } else {
        const varias = await sessao.entrar(email, senha, codigoMfa, token ?? undefined, criarSenha ? novaSenha : undefined);
        if (varias) {
          entrouAqui.current = false;
          setEscolha(varias);
          return;
        }
      }
      router.replace('/');
    } catch (e) {
      entrouAqui.current = false;
      falha = e;
      if (bloqueioDaEntrada(e, publico)) {
        aoBloquear(e);
      } else if (daEscolha && escolhaVencida(e)) {
        voltarAoFormulario(TEXTO_ESCOLHA_VENCIDA);
      } else if (pedeCodigoMfa(e)) {
        setPedirCodigo(true);
      } else if (pedeNovaSenha(e)) {
        setCriarSenha(true);
      } else if (criarSenha && (e as { status?: unknown }).status === 400 && !mensagemDaVerificacao(e)
        && Object.keys(errosPorCampo(e)).length === 0) {
        // Regra da senha nova (tamanho, igual ao e-mail, igual à provisória): embaixo do campo. A verificação humana
        // recusada e o erro que já aponta o campo seguem pelo `separarErros`.
        mostrar({ novaSenha: textoDoErro(e) }, null);
      } else {
        const separados = separarErros(e, refs.map(([c]) => c), mensagemDaVerificacao(e) ?? textoDoErro(e));
        mostrar(separados.campos, separados.geral);
      }
    } finally {
      travaDoEnvio.current = false;
      setEnviando(false);
      // O token é de uso único: também o do 1º envio (que pediu o MFA) já foi gasto; o 2º espera um novo.
      if (!daEscolha) verificacao.depoisDoEnvio(falha);
    }
  };

  const voltar = () => {
    // Do passo da conta escolhida (código ou senha nova), volta para a lista do "Entrar como".
    if (conta) {
      setConta(null);
      setPedirCodigo(false);
      setCodigo('');
    } else {
      setSenha('');
    }
    setCriarSenha(false);
    setNovaSenha('');
    setRepetida('');
    setCampos({});
    setErro(null);
  };

  /** Sai do "Entrar como" para o formulário (Voltar ou a escolha que venceu): o e-mail fica, a senha e o resto saem. */
  function voltarAoFormulario(mensagem: string | null) {
    voltouDaEscolha.current = true;
    setEscolha(null);
    setConta(null);
    setPedirCodigo(false);
    setCodigo('');
    setCriarSenha(false);
    setSenha('');
    setNovaSenha('');
    setRepetida('');
    setCampos({});
    setErro(mensagem);
  }

  /** Toque num cartão do "Entrar como": abre a sessão, ou leva ao código do MFA ou à senha nova; o resto vira o erro do cartão. */
  const escolher = async (escolhida: ContaDaEscolha) => {
    if (!escolha) return;
    try {
      await sessao.escolherConta(escolha.token, escolhida.usuarioId);
      router.replace('/');
    } catch (e) {
      if (pedeCodigoMfa(e)) {
        setConta(escolhida);
        setPedirCodigo(true);
      } else if (pedeNovaSenha(e)) {
        setConta(escolhida);
        setCriarSenha(true);
      } else if (escolhaVencida(e)) {
        voltarAoFormulario(TEXTO_ESCOLHA_VENCIDA);
      } else {
        if (!bloqueioDaEntrada(e, publico)) throw e;
        aoBloquear(e);
      }
    }
  };

  if (escolha && !conta) return <EntrarComo escolha={escolha} aoTocar={escolher} aoVoltar={() => voltarAoFormulario(null)} />;

  // Um só cartão para os dois passos: erro, verificação humana e botão ficam no mesmo lugar e o widget não é remontado
  // ao trocar de passo (o token novo chega como no passo do código do MFA).
  return (
    <TelaPublica comFundo titulo={criarSenha ? 'Crie sua senha' : textos.titulo}
      subtitulo={criarSenha ? 'Seu treinador criou uma senha provisória. Escolha agora a sua senha para entrar.'
        : conta ? `Entrando como ${descricaoDaConta(conta)}.` : textos.subtitulo}>
      <Cartao>
        {criarSenha ? (
          <>
            <CampoSenha ref={refNovaSenha} rotulo="Nova senha" valor={novaSenha} aoMudar={setNovaSenha} erro={campos.novaSenha}
              autoComplete="new-password" textContentType="newPassword" ajuda="Mínimo de 8 caracteres." />
            {/* O e-mail do passo anterior, para o gerenciador salvar a senha nova na conta certa (oculto, só na web). */}
            <UsuarioParaOGerenciador email={email} />
            <CampoSenha ref={refRepetida} rotulo="Repita a nova senha" valor={repetida} aoMudar={setRepetida} erro={campos.repetida}
              autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void enviar()} returnKeyType="go" />
          </>
        ) : (
          <>
            {conta ? null : (<>
            <Campo ref={refEmail} rotulo="E-mail" valor={email} aoMudar={setEmail} erro={campos.email} autoCapitalize="none" autoComplete="email"
              autoCorrect={false} keyboardType="email-address" inputMode="email" textContentType="emailAddress" returnKeyType="next"
              onSubmitEditing={() => refSenha.current?.focus()} submitBehavior="submit" />
            <View>
              <CampoSenha ref={refSenha} rotulo="Senha" valor={senha} aoMudar={setSenha} erro={campos.senha} autoComplete="current-password"
                textContentType="password" onSubmitEditing={() => void enviar()} returnKeyType="go" />
              {/* Junto do campo a que se refere, antes da verificação e do botão. */}
              <View style={estilos.junto}>
                <LinkTexto href="/esqueci-senha" texto="Esqueci minha senha" />
              </View>
            </View>
            </>)}
            {pedirCodigo ? (
              <Campo ref={refCodigo} rotulo="Código de verificação" valor={codigo} aoMudar={setCodigo} erro={campos.codigoMfa} autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code"
                textContentType="oneTimeCode" ajuda="Do aplicativo autenticador. Sem o celular, use um código de recuperação."
                onSubmitEditing={() => void enviar()} returnKeyType="go" />
            ) : null}
          </>
        )}
        {erro ? <MensagemErro texto={erro} /> : null}
        {verificacao.exigida && !conta ? (
          <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave} aoReconferir={verificacao.reconferir}
            aoFalhar={verificacao.aoFalhar} />
        ) : null}
        <BotaoPublico rotulo={criarSenha ? 'Salvar e entrar' : 'Entrar'} aoTocar={() => void enviar()}
          carregando={enviando || (!conta && verificacao.esperandoToken)} desabilitado={!conta && verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
      </Cartao>
      <View style={estilos.links}>
        {criarSenha || conta ? <Botao tipo="fantasma" cheio rotulo="Voltar" aoTocar={voltar} /> : (
          <>
            {aoUsarCodigo ? <Botao tipo="fantasma" cheio rotulo={ROTULO_ENTRAR_COM_CODIGO} aoTocar={aoUsarCodigo} /> : null}
            {/* Com o código ligado, o "Primeiro acesso" é a entrada por código: o convite fica para quem recebeu um. */}
            <LinkTexto href={textos.convite.href} texto={aoUsarCodigo ? TEXTO_ATIVAR_CONVITE_COM_CODIGO : textos.convite.texto} />
            {verificacao.cadastroAberto && publico === 'TREINADOR' ? <LinkTexto href="/cadastro" texto="Criar conta de treinador" /> : null}
            {!(ehDesktop() && publico === 'TREINADOR') ? <LinkTexto href={textos.outra.href} texto={textos.outra.texto} /> : null}
          </>
        )}
      </View>
      <LinksDosTermos />
    </TelaPublica>
  );
}

const ROTULO_ENTRAR_COM_CODIGO = 'Entrar com código';
const SUBTITULO_DO_CODIGO = `Digite o seu e-mail e enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para entrar, sem senha.`;
const MOTIVO_AGUARDAR_REENVIO = 'Aguarde um pouco para pedir outro código.';

/** Enquanto a configuração pública não chega (primeira visita, sem cache): o cartão com "Carregando…", nunca um formulário trocado depois. */
function AguardandoConfiguracao() {
  const sessao = useSessao();
  if (sessao.situacao === 'autenticado') return <Redirect href="/" />;
  const textos = TEXTOS_DA_ENTRADA.ALUNO;
  return (
    <TelaPublica comFundo titulo={textos.titulo} subtitulo={textos.subtitulo}>
      <Cartao><Carregando /></Cartao>
      <LinksDosTermos />
    </TelaPublica>
  );
}

/**
 * Entrada do aluno pelo código do e-mail: e-mail → "Enviar código" (com a verificação humana, se ligada) → o código de 6
 * dígitos → sessão. Só avança com o pedido aceito (202): e-mail sem acesso liberado (404 `OTP_EMAIL_SEM_ACESSO`), limite
 * (429, com os minutos do `Retry-After`) e código indisponível (503) ficam no e-mail com um aviso de atenção. O código aceita
 * colar "123 456" ou "123-456" e entra sozinho quando chega inteiro de uma vez (colar ou preenchimento do celular). A
 * verificação humana só vale para pedir o código: no passo do código, o widget só aparece quando a contagem do "Pedir outro
 * código" acaba. O código e o e-mail ficam só no estado desta tela.
 */
function EntradaPorCodigo({ email, aoMudarEmail, aoUsarSenha, aoBloquear }: {
  email: string; aoMudarEmail: (email: string) => void; aoUsarSenha: () => void; aoBloquear: (erro: unknown) => void;
}) {
  const sessao = useSessao();
  const { avisar } = useAviso();
  const verificacao = useVerificacaoHumana();
  const textos = TEXTOS_DA_ENTRADA.ALUNO;
  const [etapa, setEtapa] = useState<EtapaDoOtp>('email');
  const [codigo, setCodigo] = useState('');
  const [campos, setCampos] = useState<{ email?: string; codigo?: string }>({});
  // Um aviso por vez: `generico` é erro (alerta de perigo); os outros tipos pedem atenção e ficam junto do campo.
  const [erro, setErro] = useState<ErroDoPedidoDoCodigo | null>(null);
  const [enviando, setEnviando] = useState<'pedir' | 'entrar' | null>(null);
  // "Entrar como": o código valeu em mais de uma conta de aluno do e-mail (só na memória desta tela).
  const [escolha, setEscolha] = useState<EscolhaDeConta | null>(null);
  // Instante do último pedido e o relógio da contagem do reenvio (só anda enquanto falta tempo).
  const [pedidoEm, setPedidoEm] = useState<number | null>(null);
  const [agora, setAgora] = useState(0);
  const travaDoEnvio = useRef(false);
  const refEmail = useRef<TextInput>(null);
  const refCodigo = useRef<TextInput>(null);
  // "Usar outro e-mail" devolve o foco ao e-mail; na abertura da tela, nada ganha foco sozinho (o teclado do celular não sobe).
  const voltouAoEmail = useRef(false);
  const segundos = segundosParaPedirOutro(pedidoEm, agora);
  const esperando = segundos > 0;
  useEffect(() => {
    if (!esperando) return undefined;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, [esperando]);
  useEffect(() => {
    if (etapa === 'codigo') refCodigo.current?.focus();
    else if (voltouAoEmail.current) {
      voltouAoEmail.current = false;
      refEmail.current?.focus();
    }
  }, [etapa]);

  if (sessao.situacao === 'autenticado') return <Redirect href="/" />;

  const mostrar = (locais: { email?: string; codigo?: string }, geral: string | null) => {
    setCampos(locais);
    setErro(geral ? { tipo: 'generico', texto: geral } : null);
    focarPrimeiroComErro(locais, [['email', refEmail], ['codigo', refCodigo]]);
  };

  const mudarEmail = (texto: string) => {
    aoMudarEmail(texto);
    // O aviso era sobre o e-mail anterior: editar o tira (o próximo envio confere de novo).
    if (erro) setErro(null);
    if (campos.email) setCampos({});
  };

  const pedir = async (tokenQueChegou?: string) => {
    if (travaDoEnvio.current) return;
    const problema = erroDoEmail(email);
    if (problema) {
      mostrar({ email: problema }, null);
      return;
    }
    const token = tokenQueChegou ?? verificacao.token;
    // Sem o token ainda: o botão carrega e o pedido sai quando ele chegar.
    if (verificacao.adiarSemToken(token, (t) => void pedir(t))) return;
    const reenvio = etapa === 'codigo';
    travaDoEnvio.current = true;
    setEnviando('pedir');
    setErro(null);
    setCampos({});
    let falha: unknown;
    try {
      await solicitarCodigoDeAcesso({ email: normalizarEmailDeAcesso(email), turnstileToken: token ?? undefined });
      // `pedir` só roda no toque ou quando o token chega; o compilador vê a ação guardada no hook e supõe o render.
      // eslint-disable-next-line react-hooks/purity
      const instante = Date.now();
      setPedidoEm(instante);
      setAgora(instante);
      setCodigo('');
      setEtapa('codigo');
      if (reenvio) {
        avisar(avisoDoCodigoEnviado(email));
        refCodigo.current?.focus();
      }
    } catch (e) {
      falha = e;
      const pedido = erroDoPedidoDoCodigo(e, retryAfterDe(e));
      const verificacaoRecusada = mensagemDaVerificacao(e);
      if (pedido.tipo === 'generico' || verificacaoRecusada) {
        const separados = separarErros(e, reenvio ? [] : ['email'], verificacaoRecusada ?? pedido.texto);
        mostrar(separados.campos, separados.geral);
      } else {
        setCampos({});
        setErro(pedido);
        // Não avança: o foco volta ao e-mail para a pessoa conferir o endereço (no reenvio, fica no código).
        if (!reenvio) refEmail.current?.focus();
      }
    } finally {
      travaDoEnvio.current = false;
      setEnviando(null);
      // O token é de uso único: o widget renova para o próximo pedido.
      verificacao.depoisDoEnvio(falha);
    }
  };

  const entrar = async (valor: string = codigo) => {
    if (travaDoEnvio.current) return;
    const problema = erroDoCodigo(valor);
    if (problema) {
      mostrar({ codigo: problema }, null);
      return;
    }
    travaDoEnvio.current = true;
    setEnviando('entrar');
    setErro(null);
    setCampos({});
    try {
      const varias = await sessao.entrarComCodigo(normalizarEmailDeAcesso(email), normalizarCodigoOtp(valor));
      if (varias) setEscolha(varias);
      else router.replace('/');
    } catch (e) {
      // Código errado ou vencido (401) é do campo; consultoria bloqueada tem estado próprio; limite, conexão e o resto vão ao alerta.
      const texto = textoDoErroDoOtp(e);
      if (bloqueioDaEntrada(e, 'ALUNO')) aoBloquear(e);
      else if (e instanceof ErroApi && e.status === 401) mostrar({ codigo: texto }, null);
      else mostrar({}, texto);
    } finally {
      travaDoEnvio.current = false;
      setEnviando(null);
    }
  };

  const mudarCodigo = (texto: string) => {
    const novo = normalizarCodigoOtp(texto);
    const chegouInteiro = codigoCompleto(novo) && novo.length - codigo.length > 1;
    setCodigo(novo);
    if (campos.codigo) setCampos({});
    // Colado ou preenchido pelo celular de uma vez: entra sem precisar do botão (digitado um a um, espera o Entrar).
    if (chegouInteiro) void entrar(novo);
  };

  const outroEmail = () => {
    voltouAoEmail.current = true;
    setEtapa('email');
    setCodigo('');
    setPedidoEm(null);
    setCampos({});
    setErro(null);
  };

  // O código já foi gasto na verificação: sair do "Entrar como" (Voltar ou a escolha que venceu) volta ao e-mail, para pedir outro.
  const sairDaEscolha = (mensagem: string | null) => {
    setEscolha(null);
    outroEmail();
    if (mensagem) setErro({ tipo: 'generico', texto: mensagem });
  };

  // No canal do código não há MFA nem senha nova: a conta escolhida abre direto.
  const escolher = async (conta: ContaDaEscolha) => {
    if (!escolha) return;
    try {
      await sessao.escolherConta(escolha.token, conta.usuarioId);
      router.replace('/');
    } catch (e) {
      if (bloqueioDaEntrada(e, 'ALUNO')) {
        aoBloquear(e);
        return;
      }
      if (!escolhaVencida(e)) throw e;
      sairDaEscolha(TEXTO_ESCOLHA_VENCIDA);
    }
  };

  if (escolha) return <EntrarComo escolha={escolha} aoTocar={escolher} aoVoltar={() => sairDaEscolha(null)} />;

  const widget = verificacao.exigida ? (
    <VerificacaoHumana siteKey={verificacao.siteKey} onToken={verificacao.aoReceberToken} chave={verificacao.chave} aoReconferir={verificacao.reconferir}
      aoFalhar={verificacao.aoFalhar} />
  ) : null;
  const pedindo = enviando === 'pedir' || verificacao.esperandoToken;

  if (etapa === 'email') {
    return (
      <TelaPublica comFundo titulo={textos.titulo} subtitulo={SUBTITULO_DO_CODIGO}>
        <Cartao>
          <View>
            <Campo ref={refEmail} rotulo="E-mail" valor={email} aoMudar={mudarEmail} erro={campos.email} ajuda={AJUDA_DO_EMAIL_DE_ACESSO}
              autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address" inputMode="email"
              textContentType="emailAddress" returnKeyType="send" onSubmitEditing={() => void pedir()} maxLength={254} />
            <AvisoDoPedido erro={erro} />
          </View>
          {erro?.tipo === 'generico' ? <MensagemErro texto={erro.texto} /> : null}
          {widget}
          <BotaoPublico rotulo="Enviar código" aoTocar={() => void pedir()}
            carregando={pedindo} desabilitado={verificacao.falhou} motivo={MOTIVO_VERIFICACAO_FALHOU} />
        </Cartao>
        <View style={estilos.links}>
          <Botao tipo="fantasma" cheio rotulo={ROTULO_ENTRAR_COM_SENHA} aoTocar={aoUsarSenha} />
          <LinkTexto href={textos.outra.href} texto={textos.outra.texto} />
        </View>
        <LinksDosTermos />
      </TelaPublica>
    );
  }

  const motivoDoReenvio = esperando ? MOTIVO_AGUARDAR_REENVIO : verificacao.falhou ? MOTIVO_VERIFICACAO_FALHOU : undefined;
  return (
    <TelaPublica comFundo titulo="Digite o código" subtitulo={avisoDoCodigoEnviado(email)}>
      <Cartao>
        <View>
          <Campo ref={refCodigo} rotulo={`Código de ${TAMANHO_DO_CODIGO} dígitos`} valor={codigo} aoMudar={mudarCodigo} erro={campos.codigo} mono
            inputMode="numeric" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCorrect={false}
            returnKeyType="go" onSubmitEditing={() => void entrar()} ajuda={DICA_DE_SPAM} />
          <AvisoDoPedido erro={erro} />
        </View>
        {erro?.tipo === 'generico' ? <MensagemErro texto={erro.texto} /> : null}
        <BotaoPublico rotulo="Entrar" aoTocar={() => void entrar()} carregando={enviando === 'entrar'} />
      </Cartao>
      <View style={estilos.links}>
        {/* A verificação do reenvio só quando ele pode ser pedido: durante a contagem não há o que verificar. */}
        {esperando ? null : widget}
        <Botao tipo="fantasma" cheio rotulo={rotuloDoPedirOutro(segundos)} aoTocar={() => void pedir()} carregando={pedindo}
          desabilitado={!!motivoDoReenvio} motivo={motivoDoReenvio} />
        <Botao tipo="fantasma" cheio rotulo="Usar outro e-mail" aoTocar={outroEmail} />
        <Botao tipo="fantasma" cheio rotulo={ROTULO_ENTRAR_COM_SENHA} aoTocar={aoUsarSenha} />
      </View>
      <LinksDosTermos />
    </TelaPublica>
  );
}

/**
 * Aviso de atenção do pedido do código (sem acesso, limite, indisponível), logo abaixo do campo. A região viva fica sempre
 * montada (vazia sem aviso, sem ocupar espaço) para o leitor de tela anunciar o texto quando ele entra ou muda; o `Alerta`
 * de atenção sozinho não é região viva.
 */
function AvisoDoPedido({ erro }: { erro: ErroDoPedidoDoCodigo | null }) {
  const aviso = erro && erro.tipo !== 'generico' ? erro : null;
  return (
    <View accessibilityLiveRegion="polite" aria-live="polite">
      {aviso ? (
        <View style={estilos.aviso}>
          <Alerta tom="atencao" texto={aviso.texto}>
            {aviso.tipo === 'semAcesso' ? (
              <View style={estilos.junto}><LinkTexto href="/convite" texto={TEXTO_ATIVAR_CONVITE_COM_CODIGO} /></View>
            ) : null}
          </Alerta>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  junto: { alignItems: 'flex-start' },
  links: { alignItems: 'center' },
  // O mesmo vão do cartão entre o campo e o aviso (o aviso fica dentro do grupo do campo).
  aviso: { marginTop: espaco(2) },
});
