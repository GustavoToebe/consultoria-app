import { RefreshCw } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { retryAfterDe } from '../../api/cliente';
import { autorizarOutrasAgendasGoogle, desligarOutrasAgendasGoogle, escolherOutrasAgendasGoogle, listarOutrasAgendasGoogle } from '../../api/rotas';
import type { OutraAgendaGoogle } from '../../api/tipos';
import { falhaDasOutras, limiteDasOutras, MAXIMO_DE_OUTRAS_AGENDAS, VOLTOU_SEM_RESPOSTA } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { useVersaoDaSessao } from '../../ui/cacheDaSessao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { MarcadorDaAgenda } from '../agenda/itemDaAgenda';
import { conferindoOutras, esquecerOutrasAgendas, esquecerQuePararam, marcarIda, marcarOutras, pararamSozinhas, tirarIda } from './outrasAgendas';
import { AvisoComCodigo } from './PecasDoGoogle';

/** O texto da API, menos o do limite de pedidos, que é o do login. */
const textoDaFalha = (e: unknown): string => limiteDasOutras(codigoApi(e), retryAfterDe(e)) ?? textoDoErro(e);

/** Por que a opção não ligou ou parou: o código da API, o motivo do Google ou `VOLTOU_SEM_RESPOSTA`. */
export interface FalhaDaOpcao { motivo: string | null; codigo: string | null }

/**
 * "Ver meus outros compromissos" (29/12, `docs/planos/google-outras-agendas.md`): a segunda permissão do Google, à parte da que
 * conecta a agenda "Overtraining". Ligar explica o que vai ser lido e só então leva ao Google; recusar, fechar, escolher outra conta ou
 * desmarcar algo deixa a opção desligada e a conexão como estava, com o aviso aqui. Ligada, escolhe quais agendas aparecem
 * (nenhuma vem marcada). Desligar tira tudo da tela e da memória antes de o servidor responder. Ligar só na web, como conectar.
 */
export function CartaoDasOutrasAgendas({ ligadas, comConta, offline, falhaDoRetorno, aoTentar }: {
  ligadas: boolean; comConta: boolean; offline: boolean;
  falhaDoRetorno: FalhaDaOpcao | null;
  /** Uma tentativa nova (ligar ou desligar): o aviso do retorno anterior sai. */
  aoTentar: () => void;
}) {
  const { usuario } = useSessao();
  const { avisar } = useAviso();
  const usuarioId = usuario?.id;
  const [explicar, setExplicar] = useState(false);
  const [ocupado, setOcupado] = useState<'ligar' | 'desligar' | null>(null);
  const [falha, setFalha] = useState<FalhaDaOpcao | null>(null);
  const [naoDesligou, setNaoDesligou] = useState<unknown>(null);

  // Voltou do Google sem resposta: pelo voltar do navegador (a página refeita ou, no `pageshow`, a mesma de antes, com o botão ainda
  // girando) ou abrindo o app de novo depois de fechar a janela.
  useEffect(() => {
    if (!usuarioId) return undefined;
    let vivo = true;
    const conferir = () => void tirarIda(usuarioId).then((foi) => { if (vivo && foi) setFalha({ motivo: VOLTOU_SEM_RESPOSTA, codigo: null }); });
    conferir();
    if (Platform.OS !== 'web') return () => { vivo = false; };
    const aoVoltar = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setOcupado(null);
      setExplicar(false);
      conferir();
    };
    window.addEventListener('pageshow', aoVoltar);
    return () => { vivo = false; window.removeEventListener('pageshow', aoVoltar); };
  }, [usuarioId]);

  // O acesso retirado no Google, descoberto na Agenda ou na lista daqui, fica dito aqui até a próxima tentativa.
  const pararam = pararamSozinhas(useVersaoDaSessao());

  const tentar = (qual: 'ligar' | 'desligar') => {
    setOcupado(qual);
    setFalha(null);
    setNaoDesligou(null);
    esquecerQuePararam();
    aoTentar();
  };
  const ligar = async () => {
    tentar('ligar');
    try {
      const { url } = await autorizarOutrasAgendasGoogle();
      if (usuarioId) await marcarIda(usuarioId);
      window.location.assign(url);
    } catch (e: unknown) {
      setFalha({ motivo: codigoApi(e) ?? null, codigo: errosPorCampo(e).codigoDeSuporte ?? null });
      setExplicar(false);
      setOcupado(null);
    }
  };
  const desligar = async () => {
    tentar('desligar');
    marcarOutras(false);
    try {
      await desligarOutrasAgendasGoogle();
      // De novo: uma leitura da conexão pedida antes do toque pode ter chegado depois dele.
      marcarOutras(false);
      avisar('Opção desligada. Os outros compromissos saíram do app.', 'neutro');
    } catch (e: unknown) {
      marcarOutras(true);
      setNaoDesligou(e);
    } finally {
      setOcupado(null);
    }
  };

  const motivo = falhaDoRetorno ?? falha ?? (pararam ? { motivo: 'GOOGLE_AGENDA_OUTRAS_REVOGADO', codigo: null } : null);
  // Ligada, só o retorno que acabou de falhar interessa: o servidor manteve a autorização anterior.
  const aviso = motivo && comConta && (!ligadas || falhaDoRetorno) ? { ...falhaDasOutras(motivo.motivo, ligadas), codigo: motivo.codigo } : null;
  const soNoNavegador = Platform.OS !== 'web' && !ligadas;
  const bloqueio = offline ? 'Sem internet.' : !comConta ? 'Conecte a sua conta do Google primeiro.' : soNoNavegador ? 'Para ligar, abra o app no navegador.' : null;
  return (
    <Cartao titulo="Outras agendas do Google">
      {aviso ? <AvisoComCodigo mensagem={aviso.mensagem} oQueFazer={aviso.oQueFazer} codigo={aviso.codigo} /> : null}
      {naoDesligou ? <MensagemErro texto={`A opção continua ligada. ${textoDoErro(naoDesligou)}`} erro={naoDesligou} /> : null}
      <InterruptorComMotivo rotulo="Ver meus outros compromissos" ajuda="Aparecem na sua Agenda, só leitura e só para você." valor={ligadas}
        aoMudar={(v) => { if (ocupado) return; if (v) setExplicar(true); else void desligar(); }} desabilitado={!!bloqueio} motivo={bloqueio} />
      {ligadas ? <EscolhaDasAgendas offline={offline} /> : null}
      <PainelConfirmacao
        visivel={explicar}
        titulo="Ver meus outros compromissos?"
        mensagem="O Overtraining vai ler os nomes das suas agendas do Google e os compromissos das que você escolher, só para leitura, e os seus alunos não veem."
        rotuloConfirmar="Continuar no Google"
        carregando={ocupado === 'ligar'}
        aoConfirmar={() => void ligar()}
        aoCancelar={() => setExplicar(false)}
      >
        <Texto variante="suave">No Google, escolha a conta que já está conectada e deixe todas as permissões marcadas.</Texto>
      </PainelConfirmacao>
    </Cartao>
  );
}

/** As agendas das quais a pessoa é dona. Os nomes ficam só nesta peça: saem com ela quando a opção desliga. */
function EscolhaDasAgendas({ offline }: { offline: boolean }) {
  const lista = useCarregar('outras-agendas-do-google', () => conferindoOutras(listarOutrasAgendasGoogle()));
  /** A escolha na tela enquanto grava; falhou, volta ao gravado. */
  const [marcadas, setMarcadas] = useState<readonly string[] | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const aGravar = useRef<readonly string[] | null>(null);
  const gravando = useRef(false);

  // Um pedido por vez, sempre com a escolha inteira: tocar rápido em várias nunca deixa valer uma resposta velha.
  const gravar = async (ids: readonly string[]) => {
    setMarcadas(ids);
    setErro(null);
    aGravar.current = ids;
    if (gravando.current) return;
    gravando.current = true;
    try {
      while (aGravar.current) {
        const envio = aGravar.current;
        aGravar.current = null;
        esquecerOutrasAgendas();
        lista.definir(await conferindoOutras(escolherOutrasAgendasGoogle(envio)));
      }
    } catch (e: unknown) {
      aGravar.current = null;
      setErro(e);
    }
    // Depois da resposta também: a Agenda pode ter lido com a escolha antiga no meio do caminho.
    esquecerOutrasAgendas();
    gravando.current = false;
    setMarcadas(null);
  };

  const agendas: OutraAgendaGoogle[] | undefined = lista.dados;
  if (!agendas) {
    return lista.erro ? <MensagemErro texto={`Não deu para ler as suas agendas. ${textoDaFalha(lista.erro)}`} erro={lista.erro} tentarDeNovo={lista.recarregar} />
      : <Carregando texto="Lendo as suas agendas do Google" />;
  }
  if (!agendas.length) {
    return (
      <View style={estilos.bloco}>
        <Texto variante="suave">Nenhuma outra agenda sua no Google. Só aparecem aqui as agendas das quais você é dono.</Texto>
        <Botao rotulo="Procurar de novo" tipo="secundario" Icone={RefreshCw} aoTocar={lista.recarregar} carregando={lista.carregando} style={estilos.noComeco} />
      </View>
    );
  }
  const escolhidas = marcadas ?? agendas.filter((a) => a.escolhida).map((a) => a.id);
  const cheio = escolhidas.length >= MAXIMO_DE_OUTRAS_AGENDAS;
  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo">Quais agendas aparecem</Texto>
      <View role="group" aria-label="Quais agendas aparecem" style={estilos.lista}>
        {agendas.map((a) => {
          const marcada = escolhidas.includes(a.id);
          return <CaixaSelecao key={a.id} rotulo={a.nome} marcado={marcada} marca={<MarcadorDaAgenda cor={a.cor ?? 'ARDOSIA'} />}
            desabilitado={offline || (cheio && !marcada)} ajuda={cheio && !marcada ? `Até ${MAXIMO_DE_OUTRAS_AGENDAS} agendas: desmarque uma para trocar.` : undefined}
            aoMudar={(v) => void gravar(v ? [...escolhidas, a.id] : escolhidas.filter((id) => id !== a.id))} />;
        })}
      </View>
      <Texto variante="suave" accessibilityLiveRegion="polite">
        {`${escolhidas.length === 0 ? 'Nenhuma escolhida: nada aparece na Agenda ainda.' : escolhidas.length === 1 ? '1 agenda aparece na sua Agenda.' : `${escolhidas.length} agendas aparecem na sua Agenda.`}${marcadas ? ' Salvando…' : ''}`}
      </Texto>
      {erro ? <MensagemErro texto={`A escolha não foi salva. ${textoDaFalha(erro)}`} erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  lista: { gap: espaco(1) },
  noComeco: { alignSelf: 'flex-start' },
});
