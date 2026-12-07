import { router } from 'expo-router';
import { UserX } from 'lucide-react-native';
import { useRef, useState } from 'react';

import { pedirCodigoParaExcluirConta } from '../../api/rotas';
import { entradaDoPublico } from '../../dominio/entradaPorPublico';
import {
  AVISO_DO_CODIGO_DA_EXCLUSAO, avisoDeNaoEnviados, credencialDaExclusao, EXPLICACAO_DA_EXCLUSAO, formaDeConfirmarExclusao, motivoParaNaoExcluirCom,
  PALAVRA_DE_CONFIRMACAO, type FormaDeConfirmarExclusao,
} from '../../dominio/excluirConta';
import { normalizarCodigoOtp, TAMANHO_DO_CODIGO, textoDoErroDoOtp } from '../../dominio/otpAluno';
import { naoEnviadosDoAparelho } from '../../dominio/treinosNaoEnviados';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoSenha } from '../../ui/CampoSenha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { LinhaDaConta } from './SecaoDaConta';
import { DICA_DE_SPAM } from '../../dominio/dicaDeSpam';
import { MOTIVO_AGUARDAR_REENVIO, useReenvioDoCodigo } from './useReenvioDoCodigo';

/**
 * "Excluir minha conta" (App Store 5.1.1(v), LGPD): a última linha do cartão Segurança da Conta do aluno (28/11; antes um
 * botão solto depois das seções), com o título em `perigo`, a frase do que acontece e o ›. O painel explica o que se apaga
 * e o que fica, pede quem é (a senha ou, desde 04/12 (D6), um código de 6 dígitos enviado ao e-mail: o único caminho de quem
 * nunca criou senha) e a palavra EXCLUIR (a API confere tudo) e, ao concluir, apaga tudo do aparelho como o "Sair"
 * (inclusive a fila de envio) e volta ao Entrar. `temSenha` vem da Conta (nulo = não se sabe: começa pela senha, e o código
 * continua a um toque). Sem sessão no servidor (modo offline) a tela nem a põe no cartão: a exclusão é no servidor.
 */
export function LinhaExcluirConta({ temSenha }: { temSenha: boolean | null }) {
  const sessao = useSessao();
  const aluno = useAluno();
  const { avisar } = useAviso();
  const reenvio = useReenvioDoCodigo();
  const [aberto, setAberto] = useState(false);
  // Escolha da pessoa ("Usar um código do e-mail" / "Usar a senha"); sem escolha, vale a da conta.
  const [escolha, setEscolha] = useState<FormaDeConfirmarExclusao | null>(null);
  const [credencial, setCredencial] = useState('');
  const [palavra, setPalavra] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const aberturas = useRef(0);

  if (sessao.offline) return null;

  const forma = escolha ?? formaDeConfirmarExclusao(temSenha);

  const fechar = () => {
    aberturas.current += 1;
    setAberto(false);
    setEscolha(null);
    setCredencial('');
    setPalavra('');
    setErro(null);
    reenvio.limpar();
  };

  const trocarForma = (nova: FormaDeConfirmarExclusao) => {
    setEscolha(nova);
    setCredencial('');
    setErro(null);
  };

  const pedirCodigo = () => {
    if (pedindo || reenvio.esperando) return;
    const abertura = aberturas.current;
    setPedindo(true);
    setErro(null);
    pedirCodigoParaExcluirConta().then(
      () => {
        setPedindo(false);
        // Fechou o painel enquanto pedia: não reabre já no passo do código.
        if (abertura !== aberturas.current) return;
        if (reenvio.pedido) avisar('Enviamos outro código para o seu e-mail.');
        reenvio.marcarPedido();
      },
      (e: unknown) => {
        setPedindo(false);
        if (abertura === aberturas.current) setErro(textoDoErroDoOtp(e));
      },
    );
  };

  const excluir = () => {
    setExcluindo(true);
    setErro(null);
    sessao.excluirConta(credencialDaExclusao(forma, credencial), palavra).then(
      () => {
        avisar('Conta excluída.', 'sucesso');
        router.replace(entradaDoPublico('ALUNO'));
      },
      (e: unknown) => {
        setExcluindo(false);
        setErro(forma === 'CODIGO' ? textoDoErroDoOtp(e) : textoDoErro(e));
      },
    );
  };

  const motivo = forma === 'CODIGO' && !reenvio.pedido ? 'Envie o código para o seu e-mail.' : motivoParaNaoExcluirCom(forma, credencial, palavra);
  const mensagem = [EXPLICACAO_DA_EXCLUSAO, avisoDeNaoEnviados(...naoEnviadosDoAparelho(aluno))].filter(Boolean).join(' ');

  return (
    <>
      <LinhaDaConta titulo="Excluir minha conta" resumo="Apaga os seus dados pessoais desta consultoria. Não tem volta." Icone={UserX} perigo
        aoTocar={() => setAberto(true)} />
      <PainelConfirmacao
        visivel={aberto}
        titulo="Excluir a sua conta?"
        mensagem={mensagem}
        rotuloConfirmar="Excluir minha conta"
        perigo
        carregando={excluindo}
        desabilitado={!!motivo}
        motivo={motivo ?? undefined}
        aoConfirmar={excluir}
        aoCancelar={fechar}>
        {forma === 'SENHA' ? (
          <>
            <CampoSenha rotulo="Sua senha" valor={credencial} aoMudar={setCredencial} autoComplete="current-password" />
            <LinhaDeAcoes>
              <Botao tipo="fantasma" rotulo="Usar um código do e-mail" aoTocar={() => trocarForma('CODIGO')} />
            </LinhaDeAcoes>
          </>
        ) : (
          <>
            {reenvio.pedido ? (
              <>
                <Texto variante="suave" accessibilityLiveRegion="polite">{AVISO_DO_CODIGO_DA_EXCLUSAO}</Texto>
                <Texto variante="suave">{DICA_DE_SPAM}</Texto>
                <Campo rotulo={`Código de ${TAMANHO_DO_CODIGO} dígitos`} valor={credencial} aoMudar={(t) => setCredencial(normalizarCodigoOtp(t))} mono
                  inputMode="numeric" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCorrect={false} />
              </>
            ) : (
              <Texto variante="suave">{`Para confirmar que é você, enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para o seu e-mail.`}</Texto>
            )}
            <LinhaDeAcoes>
              {reenvio.pedido ? (
                <Botao tipo="fantasma" rotulo={reenvio.rotulo} carregando={pedindo} desabilitado={reenvio.esperando} motivo={MOTIVO_AGUARDAR_REENVIO}
                  aoTocar={pedirCodigo} />
              ) : <Botao tipo="acao" rotulo="Enviar código" carregando={pedindo} aoTocar={pedirCodigo} />}
              {/* Quem nunca criou senha não tem a outra forma. */}
              {temSenha !== false ? <Botao tipo="fantasma" rotulo="Usar a senha" aoTocar={() => trocarForma('SENHA')} /> : null}
            </LinhaDeAcoes>
          </>
        )}
        <Campo rotulo={`Digite ${PALAVRA_DE_CONFIRMACAO} para confirmar`} valor={palavra} aoMudar={setPalavra}
          autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
        {erro ? <MensagemErro texto={erro} /> : null}
      </PainelConfirmacao>
    </>
  );
}
