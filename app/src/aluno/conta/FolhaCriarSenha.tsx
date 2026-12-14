import { codigoApi } from '@plataforma/web';
import { KeyRound, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { pedirCodigoParaCriarSenha } from '../../api/rotas';
import { normalizarCodigoOtp, TAMANHO_DO_CODIGO } from '../../dominio/otpAluno';
import { errosDaNovaSenha } from '../../dominio/senhaProvisoria';
import { AVISO_DO_CODIGO_DA_SENHA, motivoDeCriarSenha, problemaNoCampoDaNovaSenha, textoDoErroDeCriarSenha } from '../../dominio/trocaDeSenha';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoSenha } from '../../ui/CampoSenha';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { UsuarioParaOGerenciador } from '../../ui/TrocarSenha';
import { DICA_DE_SPAM } from '../../dominio/dicaDeSpam';
import { MOTIVO_AGUARDAR_REENVIO, useReenvioDoCodigo } from './useReenvioDoCodigo';

/**
 * "Criar senha" da Conta (04/12, D15): o aluno que entra só pelo código do e-mail não tem senha atual, então confirma que o
 * e-mail é dele com um código de 6 dígitos (`POST /eu/senha/codigo`) e escolhe a senha (`RegrasSenha`, repetida). Criar abre
 * uma sessão nova e encerra as outras (`sessao.criarSenha`). `aoCriar` relê se a conta tem senha (também no 409 de quem já
 * tem: a Conta passa a oferecer "Trocar senha"). Fechar apaga o que foi digitado (a folha desmonta).
 */
export function FolhaCriarSenha({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: () => void }) {
  const sessao = useSessao();
  const { avisar } = useAviso();
  const reenvio = useReenvioDoCodigo();
  const [codigo, setCodigo] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [criando, setCriando] = useState(false);

  const email = sessao.usuario?.email;
  const naoConfere = errosDaNovaSenha(nova, repetida).repetida;
  const motivo = sessao.offline ? 'Sem conexão.'
    : !reenvio.pedido ? 'Envie o código para o seu e-mail.'
      : motivoDeCriarSenha(codigo, nova, email) ?? (!repetida ? 'Repita a nova senha.' : naoConfere ?? null);

  const falhou = (e: unknown) => {
    setErro(textoDoErroDeCriarSenha(e));
    if (codigoApi(e) === 'SENHA_JA_DEFINIDA') aoCriar();
  };

  const pedir = () => {
    if (pedindo || reenvio.esperando) return;
    setPedindo(true);
    setErro(null);
    pedirCodigoParaCriarSenha().then(
      () => {
        setPedindo(false);
        if (reenvio.pedido) avisar('Enviamos outro código para o seu e-mail.');
        reenvio.marcarPedido();
      },
      (e: unknown) => {
        setPedindo(false);
        falhou(e);
      },
    );
  };

  const criar = async () => {
    if (motivo || criando) return;
    setCriando(true);
    setErro(null);
    try {
      await sessao.criarSenha(normalizarCodigoOtp(codigo), nova);
      avisar('Senha criada. Agora você também pode entrar com ela. As outras sessões foram encerradas.', 'sucesso');
      aoCriar();
      aoFechar();
    } catch (e) {
      falhou(e);
      setCriando(false);
    }
  };

  return (
    <Folha visivel lateral detalhe titulo="Criar senha" aoFechar={aoFechar}
      rodape={<Botao rotulo="Criar senha" carregando={criando} desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={() => void criar()} />}>
      <ListaComIcones itens={[
        { icone: Mail, texto: 'Você entra pelo código que chega no e-mail.' },
        { icone: KeyRound, texto: 'Crie uma senha para entrar também com ela.' },
      ]} />
      <View style={estilos.grupo}>
        {reenvio.pedido ? (
          <>
            <Texto variante="suave" accessibilityLiveRegion="polite">{AVISO_DO_CODIGO_DA_SENHA}</Texto>
            <Texto variante="suave">{DICA_DE_SPAM}</Texto>
            <Campo rotulo={`Código de ${TAMANHO_DO_CODIGO} dígitos`} valor={codigo} aoMudar={(t) => setCodigo(normalizarCodigoOtp(t))} mono
              inputMode="numeric" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCorrect={false} />
            <LinhaDeAcoes>
              <Botao tipo="fantasma" rotulo={reenvio.rotulo} carregando={pedindo} desabilitado={reenvio.esperando}
                motivo={MOTIVO_AGUARDAR_REENVIO} aoTocar={pedir} />
            </LinhaDeAcoes>
          </>
        ) : (
          <>
            <Texto variante="suave">{`Para confirmar que o e-mail é seu, enviamos um código de ${TAMANHO_DO_CODIGO} dígitos${email ? ` para ${email}` : ''}.`}</Texto>
            <LinhaDeAcoes>
              <Botao tipo="acao" rotulo="Enviar código" carregando={pedindo} desabilitado={sessao.offline} motivo="Sem conexão." aoTocar={pedir} />
            </LinhaDeAcoes>
          </>
        )}
      </View>
      <CampoSenha rotulo="Nova senha" valor={nova} aoMudar={setNova} erro={problemaNoCampoDaNovaSenha(nova, email) ?? undefined}
        autoComplete="new-password" textContentType="newPassword" ajuda="Mínimo de 8 caracteres." />
      <UsuarioParaOGerenciador email={email} />
      <CampoSenha rotulo="Repita a nova senha" valor={repetida} aoMudar={setRepetida}
        erro={repetida.length >= nova.length && repetida && naoConfere ? naoConfere : undefined}
        autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void criar()} returnKeyType="go" />
      <Texto variante="pequeno">Ao criar, as outras sessões são encerradas.</Texto>
      {erro ? <MensagemErro texto={erro} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1.5) },
});
