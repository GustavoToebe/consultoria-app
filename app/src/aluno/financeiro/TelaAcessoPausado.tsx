import { router, useLocalSearchParams } from 'expo-router';
import { LogOut, RefreshCw } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { lerOpcoesOvertrainingPay } from '../../api/alunoOvertrainingPay';
import type { CobrancaDoAluno } from '../../api/financeiroTipos';
import { financeiroDoAluno, retornoDoPagamento } from '../../api/rotas';
import {
  acaoDeLinkPreferida, acaoPrincipalDoPausado, avisoAoVerificar, cobrancasDoAcessoPausado, mensagemDoAcessoPausado, seloDaProxima,
  seloDaVencida, textoDaQuantidadeDeVencidas,
} from '../../dominio/acessoPausado';
import { contatoDoAcessoPausado } from '../../dominio/contatoDaConsultoria';
import {
  acoesDePagamentoDoAluno, AVISO_RETORNO_DO_PAGAMENTO, AVISO_RETORNO_SEM_CONFIRMAR, hojeEmBrasilia, lerRetornoDoPagamento,
  pagarPermitidoNaPlataforma, plataformaDoApp, referenciaDaCobranca, type AcaoDePagamento,
} from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { AcoesDaCobranca, BotaoPagar, ICONE_DA_ACAO } from './CartaoMeuPlano';
import { ContatoDoAcessoPausado } from './ContatoDoAcessoPausado';
import { FolhaCheckoutTransparente } from './FolhaCheckoutTransparente';
import { LinhaDoAcessoPausado, TotalParaLiberar } from './PecasDoAcessoPausado';

const ERRO_SEM_INTERNET = 'Conecte-se à internet para ver suas cobranças e regularizar o acesso.';
const TEXTO_SEM_LINK = 'Seu treinador combina a forma de pagamento com você e registra quando receber.';
const TEXTO_SEM_VENCIDA = 'Não encontramos cobrança vencida em aberto. Verifique de novo para liberar o acesso.';

/**
 * Tela exclusiva exibida ao aluno quando o acesso foi pausado por atraso (redesenho de 21/12,
 * `docs/planos/acesso-pausado-do-aluno-21-12.md`). Fica FORA do `AlunoProvider` e do menu: não lê cache local nem sincroniza
 * treinos/dieta/mobilidade e reativa o app assim que o servidor liberar o perfil. Ordem: o total para liberar (só as vencidas que
 * seguram a pausa, `cobrancasDoAcessoPausado`) com a ação principal (`acaoPrincipalDoPausado`: "Pagar agora" pelo link da
 * cobrança, ou "Falar com meu treinador" sem link ou no celular sem o "Pagar" da loja, `pagarNoIos`/`pagarNoAndroid`) e o
 * "Já paguei · verificar"; as Vencidas e, mais discretas, as Próximas, que não bloqueiam; o "Sair" por último.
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
  const podePagar = pagarPermitidoNaPlataforma(plataforma, { pagarNoIos, pagarNoAndroid });
  const pagamentoOnline = carga.dados?.pagamentoOnline === true;
  const formas = carga.dados?.formasDePagamento;
  const linkProprio = carga.dados?.plano?.linkDePagamento ?? null;
  const { overtrainingPayDisponivel, cpfPagadorCadastrado } = lerOpcoesOvertrainingPay(carga.dados);
  const acoesDaCobranca = (c: CobrancaDoAluno): AcaoDePagamento[] =>
    acoesDePagamentoDoAluno(plataforma, pagamentoOnline, { pagarNoIos, pagarNoAndroid }, c.tipo, {
      formas,
      temLinkProprio: !!linkProprio,
      cobrancaAutomatica: c.cobrancaAutomatica,
      overtrainingPayDisponivel,
      cpfPagadorCadastrado,
    });

  const { vencidas, proximas, totalCentavos } = cobrancasDoAcessoPausado(carga.dados?.abertas ?? []);
  const acoesDasVencidas = vencidas.map((c) => ({ id: c.id, acoes: acoesDaCobranca(c) }));
  const acoesDoCartao = [...new Set(acoesDasVencidas.flatMap((c) => c.acoes))];
  const principal = acaoPrincipalDoPausado(acoesDasVencidas);
  const mensagem = mensagemDoAcessoPausado(vencidas);
  const contato = contatoDoAcessoPausado(whatsappDaConsultoria, emailDaConsultoria, mensagem);
  const semInternet = offline || (carga.erro instanceof ErroApi && carga.erro.semConexao);
  const hoje = hojeEmBrasilia();
  // A cor da marca fica num botão só: o de pagar (o da mais antiga), o WhatsApp sem link, ou o verificar quando nada mais cabe.
  const contatoEhPrincipal = principal.tipo === 'contato' && contato?.tipo === 'whatsapp';
  const verificarEhPrincipal = !semInternet && !carga.erro && principal.tipo !== 'pagar' && !contatoEhPrincipal;

  const verificarAgora = async () => {
    setVerificando(true);
    setAvisoPendente(null);
    try {
      await recarregarPerfil();
      recarregar();
      // Se o servidor já destravou, o layout desmonta esta tela logo após o state commit.
      const aviso = avisoAoVerificar(acoesDasVencidas.map((c) => c.acoes), podePagar);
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

  const botaoVerificar = (
    <Botao
      // No celular sem o "Pagar" da loja nada fala de pagamento (D16).
      rotulo={podePagar ? 'Já paguei · verificar' : 'Verificar meu acesso'}
      tipo={verificarEhPrincipal ? 'primario' : 'secundario'}
      Icone={RefreshCw}
      carregando={verificando}
      cheio={verificarEhPrincipal || undefined}
      aoTocar={() => { void verificarAgora(); }}
    />
  );

  const botaoDePagar = (c: CobrancaDoAluno, acao: NonNullable<ReturnType<typeof acaoDeLinkPreferida>>, primeiro: boolean, unico: boolean) => {
    const rotulo = unico ? 'Pagar agora' : `Pagar ${centavosParaTela(c.valorCentavos)}`;
    const tipo = primeiro ? 'primario' : 'secundario';
    if (acao === 'PAGAR_OVERTRAINING_PAY') {
      return (
        <Botao key={c.id} rotulo={rotulo} tipo={tipo} Icone={ICONE_DA_ACAO[acao]} cheio
          rotuloAcessivel={`${rotulo}: ${referenciaDaCobranca(c)}, ${centavosParaTela(c.valorCentavos)}`}
          aoTocar={() => setCobrancaCheckout(c)} />
      );
    }
    return <BotaoPagar key={c.id} cobranca={c} acao={acao} rotulo={rotulo} tipo={tipo} cheio linkProprio={linkProprio} aoMudar={recarregar} />;
  };

  const acaoPrincipal = () => {
    if (principal.tipo === 'pagar') {
      const unico = principal.porCobranca.length === 1;
      return (
        <View style={estilos.acoes}>
          {principal.porCobranca.map(({ id, acao }, i) => {
            const c = vencidas.find((v) => v.id === id)!;
            return botaoDePagar(c, acao, i === 0, unico);
          })}
        </View>
      );
    }
    if (principal.tipo === 'contato') {
      return (
        <View style={estilos.acoes}>
          <ContatoDoAcessoPausado whatsapp={whatsappDaConsultoria} email={emailDaConsultoria} mensagem={mensagem} principal />
          {/* Com o Pix na linha da cobrança, a forma já está na tela: a frase de "combinar" o contradiria. */}
          {podePagar && acoesDoCartao.length === 0 ? <Texto variante="suave">{TEXTO_SEM_LINK}</Texto> : null}
        </View>
      );
    }
    return <Texto variante="suave">{TEXTO_SEM_VENCIDA}</Texto>;
  };

  const subtitulo = !podePagar
    ? 'Ele volta assim que o seu treinador confirmar a regularização.'
    : vencidas.length > 1 ? 'Ele volta assim que as cobranças vencidas forem pagas.' : 'Ele volta assim que a cobrança vencida for paga.';

  return (
    <Tela largura={720}>
      <View style={estilos.cabecalho}>
        <Texto variante="titulo" nivel={1}>Seu acesso está pausado</Texto>
        <Texto variante="suave">{subtitulo}</Texto>
      </View>

      {semInternet ? (
        <MensagemErro texto={ERRO_SEM_INTERNET} tentarDeNovo={() => { void verificarAgora(); }} />
      ) : carga.erro ? (
        <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={() => { void verificarAgora(); }} />
      ) : !carga.dados && carga.carregando ? (
        <Esqueleto />
      ) : (
        <>
          <Cartao>
            <View style={estilos.cartaoDoTotal}>
              {vencidas.length > 0 ? <TotalParaLiberar totalCentavos={totalCentavos} quantidade={textoDaQuantidadeDeVencidas(vencidas.length)} /> : null}
              {acaoPrincipal()}
              <View style={estilos.acoes}>
                {botaoVerificar}
                {avisoPendente ? <Texto variante="suave" accessibilityLiveRegion="polite" aria-live="polite">{avisoPendente}</Texto> : null}
              </View>
            </View>
          </Cartao>

          {vencidas.length > 0 ? (
            <Cartao titulo="Vencidas">
              <View style={estilos.lista}>
                {vencidas.map((c) => {
                  const preferida = principal.tipo === 'pagar' ? principal.porCobranca.find((p) => p.id === c.id)?.acao : undefined;
                  const outras = (acoesDasVencidas.find((a) => a.id === c.id)?.acoes ?? []).filter((a) => a !== preferida);
                  return (
                    <LinhaDoAcessoPausado key={c.id} cobranca={c} selo={seloDaVencida(c.vencimento, hoje)} bloqueia>
                      {outras.length > 0 ? (
                        <AcoesDaCobranca cobranca={c} acoes={outras} doCartao={acoesDoCartao} linkProprio={linkProprio}
                          aoMudar={recarregar} aoAbrirCheckout={setCobrancaCheckout} />
                      ) : null}
                    </LinhaDoAcessoPausado>
                  );
                })}
              </View>
            </Cartao>
          ) : null}

          {proximas.length > 0 ? (
            <Cartao titulo="Próximas" descricao="Não bloqueia seu acesso.">
              <View style={estilos.lista}>
                {proximas.map((c) => (
                  <LinhaDoAcessoPausado key={c.id} cobranca={c} selo={seloDaProxima(c, hoje, podePagar)} bloqueia={false} />
                ))}
              </View>
            </Cartao>
          ) : null}
        </>
      )}

      {/* Do perfil (`GET /eu`), não das cobranças: aparece também sem internet ou com a lista em erro, e como apoio quando a principal é pagar. */}
      {semInternet || carga.erro ? (
        <View style={estilos.acoes}>
          <ContatoDoAcessoPausado whatsapp={whatsappDaConsultoria} email={emailDaConsultoria} mensagem={mensagem} />
          <LinhaDeAcoes alinhar="inicio">{botaoVerificar}</LinhaDeAcoes>
        </View>
      ) : principal.tipo !== 'contato' && carga.dados ? (
        <ContatoDoAcessoPausado whatsapp={whatsappDaConsultoria} email={emailDaConsultoria} mensagem={mensagem} />
      ) : null}

      <LinhaDeAcoes alinhar="inicio">
        <Botao rotulo="Sair" tipo="fantasma" Icone={LogOut} carregando={saindo} aoTocar={sairDaConta} />
      </LinhaDeAcoes>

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

const estilos = StyleSheet.create({
  cabecalho: { gap: espaco(1) },
  cartaoDoTotal: { gap: espaco(2) },
  acoes: { gap: espaco(1) },
  lista: { gap: espaco(1) },
});
