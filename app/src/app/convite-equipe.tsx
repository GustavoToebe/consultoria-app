import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { retryAfterDe } from '../api/cliente';
import { consultarConviteEquipe, enviarCodigoDoConviteEquipe } from '../api/rotas';
import type { ConviteEquipePublico } from '../api/tipos';
import {
  AVISO_CONSULTA_DO_CONVITE, consultaDoConviteFalhou, erroDoCodigoNoAceite, erroDoEnvioDoCodigo, pedeCodigoDoEmail, TEXTO_PECA_O_CODIGO,
  textoDoCodigoDoEmail,
} from '../dominio/consultaDoConviteEquipe';
import { DICA_DE_SPAM } from '../dominio/dicaDeSpam';
import {
  erroDoCodigo, normalizarCodigoOtp, rotuloDoPedirOutro, SEGUNDOS_PARA_PEDIR_OUTRO, segundosParaPedirOutro, TAMANHO_DO_CODIGO,
} from '../dominio/otpAluno';
import { bloqueioDoTeste } from '../dominio/testeEncerrado';
import { useSessao } from '../sessao/SessaoProvider';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { CampoSenha } from '../ui/CampoSenha';
import { Cartao } from '../ui/Cartao';
import { Alerta, MensagemErro } from '../ui/Estados';
import { erroDeSenhaNoCampo, focarPrimeiroComErro, separarErros } from '../ui/erros';
import { FimDoTesteNaEntrada } from '../ui/FimDoTesteNaEntrada';
import { LinkTexto } from '../ui/LinkTexto';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';
import { useSemFragmentoNoEndereco } from '../ui/useSemFragmentoNoEndereco';
import { Texto } from '../ui/Texto';

/**
 * Convite para a equipe. O código vem no fragmento do link (não vai para o servidor nem para o Referer) e sai do
 * endereço logo depois de lido. Vindo do link, o campo do código fica escondido (antes a tela pedia o código mesmo
 * assim); "Usar outro código" o mostra. Com o código na mão (do link ou digitado, 43 caracteres), a tela consulta a marca da
 * consultoria (`POST /publico/convites-equipe/consultar`, código no corpo) e mostra nome e logo, como o convite do aluno;
 * código inválido, vencido ou já aceito dá a mesma resposta, e a tela só segue sem a marca. Se a consulta falha por rede,
 * servidor ou limite, um aviso neutro diz que ainda dá para aceitar e oferece "Tentar de novo" (passo 15 da auditoria do
 * treinador, Gustavo 03/11); aceitar continua liberado. O aceite
 * (`POST /publico/convites-equipe/aceitar`) também leva o código no corpo, nunca no caminho.
 *
 * Só o link não aceita (10/12): a consulta traz o papel e o e-mail convidado mascarado, "Enviar código" manda um código de 6 dígitos
 * a esse e-mail (`POST /publico/convites-equipe/enviar-codigo`; o destino é sempre o do convite) e o aceite leva o código. Reenvio
 * com contagem de 60 s (o 429 traz o tempo que falta). O convite da Central (`exigeCodigo: false`) pula o passo.
 */
export default function ConviteEquipe() {
  const [doLink] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hash.slice(1) : ''));
  const [codigo, setCodigo] = useState(doLink);
  const [verCodigo, setVerCodigo] = useState(!doLink);
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // Erro de cada campo (C6), pelos nomes da API; o alerta fica para o erro do servidor (convite vencido, rede).
  const [campos, setCampos] = useState<Record<string, string>>({});
  const refCodigo = useRef<TextInput>(null);
  const refCodigoEmail = useRef<TextInput>(null);
  const refSenha = useRef<TextInput>(null);
  const refConfirmacao = useRef<TextInput>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fimDoTeste, setFimDoTeste] = useState<ReturnType<typeof bloqueioDoTeste>>(null);
  // Consulta e o código a que ela pertence: trocar o código esconde a marca antiga até a nova resposta.
  const [consultado, setConsultado] = useState<{ codigo: string; convite: ConviteEquipePublico } | null>(null);
  // Código de 6 dígitos do e-mail: os dígitos, o instante do último envio (contagem do reenvio) e o aviso do envio.
  const [codigoEmail, setCodigoEmail] = useState('');
  const [pedidoEm, setPedidoEm] = useState<number | null>(null);
  const [agora, setAgora] = useState(0);
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);
  const [avisoDoEnvio, setAvisoDoEnvio] = useState<string | null>(null);
  // Código cuja consulta falhou por algo que pode passar (rede, servidor, limite): mostra o aviso com "Tentar de novo".
  const [falhou, setFalhou] = useState<string | null>(null);
  // Sobe a cada "Tentar de novo" e refaz a consulta do mesmo código.
  const [tentativa, setTentativa] = useState(0);
  const sessao = useSessao();
  // Só consulta código com o tamanho certo (o de equipe tem 43 caracteres); o resultado de uma consulta velha não vale.
  useEffect(() => {
    const valor = codigo.trim();
    if (valor.length !== 43) return;
    let ativo = true;
    consultarConviteEquipe(valor).then(
      (c) => { if (ativo) { setConsultado({ codigo: valor, convite: c }); setFalhou(null); } },
      (e: unknown) => { if (ativo) { setConsultado(null); setFalhou(consultaDoConviteFalhou(e) ? valor : null); } },
    );
    return () => { ativo = false; };
  }, [codigo, tentativa]);
  const convite = consultado && consultado.codigo === codigo.trim() ? consultado.convite : null;
  const marca = convite?.consultoria ?? null;
  const avisoDaConsulta = !marca && falhou !== null && falhou === codigo.trim();
  const pedeCodigo = pedeCodigoDoEmail(convite);
  const segundos = segundosParaPedirOutro(pedidoEm, agora);
  const esperando = segundos > 0;
  useEffect(() => {
    if (!esperando) return undefined;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, [esperando]);
  // O campo do código só monta depois do primeiro envio: o foco vai a ele a cada envio.
  useEffect(() => {
    if (pedidoEm !== null) refCodigoEmail.current?.focus();
  }, [pedidoEm]);
  const enviarCodigo = async () => {
    if (!codigo.trim() || enviandoCodigo) return;
    setEnviandoCodigo(true);
    setAvisoDoEnvio(null);
    try {
      await enviarCodigoDoConviteEquipe(codigo.trim());
      const instante = Date.now();
      setPedidoEm(instante);
      setAgora(instante);
      setCodigoEmail('');
      setCampos(({ codigoEmail: _antigo, ...resto }) => resto);
    } catch (e) {
      const falha = erroDoEnvioDoCodigo(e, retryAfterDe(e));
      // Reenvio cedo demais (ou limite): a contagem mostra quanto falta, a partir do tempo que a API mandou.
      if (falha.segundos !== null) {
        const instante = Date.now();
        setPedidoEm((anterior) => anterior ?? instante + (falha.segundos! - SEGUNDOS_PARA_PEDIR_OUTRO) * 1000);
        setAgora(instante);
      }
      setAvisoDoEnvio(falha.texto);
    } finally {
      setEnviandoCodigo(false);
    }
  };
  useSemFragmentoNoEndereco();
  // Vindo do link, o código não está na tela: erro nele (local ou da API) vai ao alerta.
  const refs = [...(verCodigo ? [['codigo', refCodigo] as const] : []), ...(pedeCodigo ? [['codigoEmail', refCodigoEmail] as const] : []),
    ['senha', refSenha] as const, ['confirmacao', refConfirmacao] as const];
  const aceitar = async () => {
    const locais: Record<string, string> = {};
    if (!codigo.trim()) locais.codigo = 'Informe o código do convite.';
    if (pedeCodigo) {
      const problema = pedidoEm === null ? TEXTO_PECA_O_CODIGO : erroDoCodigo(codigoEmail);
      if (problema) locais.codigoEmail = problema;
    }
    if (senha.length < 8) locais.senha = 'A senha precisa ter pelo menos 8 caracteres.';
    else if (senha !== confirmacao) locais.confirmacao = 'As senhas não conferem.';
    setCampos(locais);
    setErro(null);
    if (Object.keys(locais).length) {
      focarPrimeiroComErro(locais, refs);
      return;
    }
    setOcupado(true);
    try {
      await sessao.aceitarConviteEquipe(codigo.trim(), senha, pedeCodigo ? normalizarCodigoOtp(codigoEmail) : undefined);
      router.replace('/treinador');
    } catch (e) {
      const fim = bloqueioDoTeste(e);
      if (fim) {
        setFimDoTeste(fim);
        return;
      }
      const senhaRecusada = erroDeSenhaNoCampo(e);
      const codigoRecusado = erroDoCodigoNoAceite(e);
      if (codigoRecusado) {
        const locais = { codigoEmail: codigoRecusado };
        setCampos(locais);
        setErro(null);
        focarPrimeiroComErro(locais, refs);
      } else if (senhaRecusada) {
        const locais = { senha: senhaRecusada };
        setCampos(locais);
        setErro(null);
        focarPrimeiroComErro(locais, refs);
      } else {
        const separados = separarErros(e, refs.map(([c]) => c));
        setCampos(separados.campos);
        setErro(separados.geral);
        focarPrimeiroComErro(separados.campos, refs);
      }
    } finally {
      setOcupado(false);
    }
  };
  if (fimDoTeste) return <FimDoTesteNaEntrada {...fimDoTeste} marca={marca} aoVoltar={() => router.replace('/treinador/entrar')} />;
  return (
    <TelaPublica comFundo titulo="Convite para a equipe" subtitulo={marca ? `Entre na equipe de ${marca.nome} como ${convite?.papel}. Confirme o seu e-mail e crie sua senha.` : 'Confirme o seu e-mail e crie sua senha para entrar na consultoria que convidou você.'} marca={marca}>
      <Cartao>
        {avisoDaConsulta ? (
          <Alerta tom="atencao" texto={AVISO_CONSULTA_DO_CONVITE}>
            <View style={estilos.acoesDoAviso}>
              <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={() => setTentativa((n) => n + 1)} />
            </View>
          </Alerta>
        ) : null}
        {verCodigo ? (
          <Campo ref={refCodigo} rotulo="Código do convite de equipe" valor={codigo} aoMudar={setCodigo} erro={campos.codigo} autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={43} />
        ) : (
          <View style={estilos.codigoDoLink}>
            <Texto variante="suave">Código do convite recebido pelo link.</Texto>
            <Botao rotulo="Usar outro código" tipo="fantasma" aoTocar={() => { setCodigo(''); setVerCodigo(true); setPedidoEm(null); setCodigoEmail(''); setAvisoDoEnvio(null); }} />
          </View>
        )}
        {pedeCodigo ? (
          <View style={estilos.codigoDoEmail}>
            <Texto variante="suave">{textoDoCodigoDoEmail(convite?.emailMascarado ?? null, pedidoEm !== null)}</Texto>
            {pedidoEm !== null ? (
              <Campo ref={refCodigoEmail} rotulo={`Código de ${TAMANHO_DO_CODIGO} dígitos`} valor={codigoEmail}
                aoMudar={(t) => { setCodigoEmail(normalizarCodigoOtp(t)); if (campos.codigoEmail) setCampos(({ codigoEmail: _antigo, ...resto }) => resto); }}
                erro={campos.codigoEmail} mono inputMode="numeric" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                autoCorrect={false} ajuda={DICA_DE_SPAM} />
            ) : campos.codigoEmail ? <MensagemDeErro erro={campos.codigoEmail} /> : null}
            <View accessibilityLiveRegion="polite" aria-live="polite">
              {avisoDoEnvio ? <Alerta tom="atencao" texto={avisoDoEnvio} /> : null}
            </View>
            <View style={estilos.acoesDoAviso}>
              <Botao rotulo={pedidoEm === null ? 'Enviar código' : rotuloDoPedirOutro(segundos)} tipo="secundario" carregando={enviandoCodigo}
                desabilitado={esperando || codigo.trim().length !== 43} motivo={esperando ? 'Aguarde um pouco para pedir outro código.' : undefined}
                aoTocar={() => void enviarCodigo()} />
            </View>
          </View>
        ) : null}
        <CampoSenha ref={refSenha} rotulo="Crie uma senha" valor={senha} aoMudar={setSenha} erro={campos.senha} autoComplete="new-password" ajuda="Mínimo de 8 caracteres." />
        <CampoSenha ref={refConfirmacao} rotulo="Confirmar senha" valor={confirmacao} aoMudar={setConfirmacao} erro={campos.confirmacao} autoComplete="new-password"
          onSubmitEditing={() => void aceitar()} returnKeyType="go" />
        {erro ? <MensagemErro texto={erro} /> : null}
        {/* Com a consultoria reconhecida, a ação usa a marca dela; sem, o contraste neutro do produto. */}
        <BotaoPublico rotulo="Criar meu acesso à equipe" carregando={ocupado} aoTocar={() => void aceitar()} cor={marca?.corPrimaria} />
      </Cartao>
      <View style={estilos.links}>
        <LinkTexto href="/convite" texto="Sou aluno" />
        <LinkTexto href="/treinador/entrar" texto="Já tenho conta" />
      </View>
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  codigoDoLink: { gap: 4 },
  codigoDoEmail: { gap: 8 },
  acoesDoAviso: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  links: { alignItems: 'center' },
});
