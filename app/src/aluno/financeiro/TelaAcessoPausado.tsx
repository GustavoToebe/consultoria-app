import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { lerOpcoesOvertrainingPay } from '../../api/alunoOvertrainingPay';
import type { CobrancaDoAluno } from '../../api/financeiroTipos';
import { financeiroDoAluno, retornoDoPagamento } from '../../api/rotas';
import { avisoAoVerificar, cobrancasDoAcessoPausado } from '../../dominio/acessoPausado';
import {
  AVISO_RETORNO_DO_PAGAMENTO, AVISO_RETORNO_SEM_CONFIRMAR, lerRetornoDoPagamento, pagarPermitidoNaPlataforma, plataformaDoApp,
} from '../../dominio/financeiro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { RetiradaNoBloqueio } from '../paginaDaConsultoria/RetirarDaPagina';
import { RetiradaDoFeedback } from '../RetiradaDoFeedback';
import { ConteudoDoAcessoPausado } from './ConteudoDoAcessoPausado';
import { FolhaCheckoutTransparente } from './FolhaCheckoutTransparente';
import { pagamentoDoAluno } from './pagamentoDoAluno';
import { LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';

const ERRO_SEM_INTERNET = 'Conecte-se à internet para ver suas cobranças e regularizar o acesso.';

/**
 * Tela exclusiva exibida ao aluno quando o acesso foi pausado por atraso (redesenho de 21/12,
 * `docs/planos/acesso-pausado-do-aluno-21-12.md`). Fica FORA do `AlunoProvider` e do menu: não lê cache local nem sincroniza
 * treinos/dieta/mobilidade e reativa o app assim que o servidor liberar o perfil. Aqui ficam a busca, o retorno do pagamento e o
 * "Já paguei · verificar"; o que aparece é o `ConteudoDoAcessoPausado`.
 */
export function TelaAcessoPausado() {
  const { usuario, offline, pagarNoIos, pagarNoAndroid, recarregarPerfil, sair, whatsappDaConsultoria, emailDaConsultoria } = useSessao();
  const { avisar } = useAviso();
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const [verificando, setVerificando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [avisoPendente, setAvisoPendente] = useState<string | null>(null);
  const [cobrancaCheckout, setCobrancaCheckout] = useState<CobrancaDoAluno | null>(null);
  const montado = useRef(true);
  const retornoTratado = useRef(false);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const carga = useCarregar(
    usuario ? `acesso-pausado-financeiro:${usuario.id}` : null,
    () => financeiroDoAluno(),
  );
  const { recarregar } = carga;

  // Retorno web da InfinitePay: avisa a API uma vez, limpa a query e recarrega o perfil para destravar sozinho.
  useEffect(() => {
    if (Platform.OS !== 'web' || retornoTratado.current) return;
    const { presente, retorno } = lerRetornoDoPagamento(params);
    if (!presente) return;
    retornoTratado.current = true;
    router.replace('/aluno');
    if (!retorno) return;
    retornoDoPagamento(retorno).then(
      async () => {
        await recarregarPerfil().catch(() => undefined);
        recarregar();
        if (montado.current) avisar(AVISO_RETORNO_DO_PAGAMENTO, 'neutro');
      },
      async () => {
        await recarregarPerfil().catch(() => undefined);
        recarregar();
        if (montado.current) avisar(AVISO_RETORNO_SEM_CONFIRMAR, 'neutro');
      },
    );
  }, [params, recarregarPerfil, recarregar, avisar]);

  // Ao voltar do navegador ou de outra aba, revalida o perfil e as cobranças automaticamente.
  useEffect(() => {
    const atualizarAoVoltar = () => {
      void recarregarPerfil().catch(() => undefined);
      recarregar();
    };
    if (Platform.OS !== 'web') {
      const assinatura = AppState.addEventListener('change', (estado) => {
        if (estado === 'active') atualizarAoVoltar();
      });
      return () => assinatura.remove();
    }
    if (typeof document === 'undefined') return;
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') atualizarAoVoltar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [recarregarPerfil, recarregar]);

  const plataforma = plataformaDoApp(Platform.OS);
  const chaves = { pagarNoIos, pagarNoAndroid };
  const podePagar = pagarPermitidoNaPlataforma(plataforma, chaves);
  const { cpfPagadorCadastrado } = lerOpcoesOvertrainingPay(carga.dados);
  const { acoesDaCobranca } = pagamentoDoAluno(carga.dados, plataforma, chaves);
  const semInternet = offline || (carga.erro instanceof ErroApi && carga.erro.semConexao);

  const verificarAgora = async () => {
    setVerificando(true);
    setAvisoPendente(null);
    try {
      await recarregarPerfil();
      recarregar();
      // Se o servidor já destravou, o layout desmonta esta tela logo após o state commit.
      const aviso = avisoAoVerificar(cobrancasDoAcessoPausado(carga.dados?.abertas ?? []).vencidas.map((c) => acoesDaCobranca(c)), podePagar);
      setTimeout(() => {
        if (!montado.current) return;
        setAvisoPendente(aviso);
        avisar(aviso, 'neutro');
      }, 0);
    } catch (erro) {
      if (montado.current) {
        const semRede = erro instanceof ErroApi && erro.semConexao;
        avisar(semRede ? ERRO_SEM_INTERNET : textoDoErro(erro), 'perigo');
      }
    } finally {
      if (montado.current) setVerificando(false);
    }
  };

  const sairDaConta = () => {
    setSaindo(true);
    void sair().finally(() => {
      if (montado.current) setSaindo(false);
    });
  };

  return (
    <Tela largura={LARGURA_LEITURA_DO_ALUNO}>
      <ConteudoDoAcessoPausado
        dados={carga.dados}
        falha={semInternet || carga.erro ? (
          <MensagemErro texto={semInternet ? ERRO_SEM_INTERNET : textoDoErro(carga.erro)} erro={semInternet ? undefined : carga.erro}
            tentarDeNovo={() => { void verificarAgora(); }} />
        ) : null}
        carregando={carga.carregando}
        podePagar={podePagar}
        acoesDaCobranca={acoesDaCobranca}
        whatsapp={whatsappDaConsultoria}
        email={emailDaConsultoria}
        verificando={verificando}
        avisoPendente={avisoPendente}
        saindo={saindo}
        aoVerificar={() => { void verificarAgora(); }}
        aoMudar={recarregar}
        aoAbrirCheckout={setCobrancaCheckout}
        aoSair={sairDaConta}
      />
      <RetiradaNoBloqueio usuarioId={usuario?.id} />
      <RetiradaDoFeedback usuarioId={usuario?.id} />

      <FolhaCheckoutTransparente
        cobranca={cobrancaCheckout}
        cpfPagadorCadastrado={cpfPagadorCadastrado}
        aoFechar={() => setCobrancaCheckout(null)}
        aoConfirmarPagamento={() => {
          void recarregarPerfil().catch(() => undefined);
          recarregar();
        }}
      />
    </Tela>
  );
}
