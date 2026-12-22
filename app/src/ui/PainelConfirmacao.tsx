import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '../components/ui/alert-dialog';
import { ESTILOS_TEXTO } from './tipografia';
import { Trash2, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '../components/ui/button';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, LINHA_DA_FAIXA, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from './Botao';
import { MensagemDeErro } from './Campo';
import { usePortalDaFolha, type PortalDaFolhaValor } from './Folha';
import { useConfirmacaoPorCima, usePortalDaFolhaDoTopo } from './historicoDasFolhas';
import { RodapeDeAcoes } from './LinhaDeAcoes';
import { sobre } from './sobre';
import { Texto } from './Texto';

interface Props {
  visivel: boolean;
  titulo: string;
  mensagem?: string;
  children?: ReactNode;
  rotuloConfirmar: string;
  rotuloCancelar?: string;
  perigo?: boolean;
  carregando?: boolean;
  /** Confirmar fica bloqueado (ex.: digitar o nome ainda não conferiu); `motivo` diz o porquê ao leitor de tela. */
  desabilitado?: boolean;
  motivo?: string;
  /**
   * Terceira ação, a principal (ex.: "Salvar e sair" da guarda), à direita do confirmar: o perigo é tonal e a principal é
   * a neutra cheia (`Botao`), então o painel continua com um destaque só.
   */
  acaoPrincipal?: { rotulo: string; aoTocar: () => void; carregando?: boolean };
  /**
   * `saida` (11/12, pedido do Gustavo): a pergunta de sair com alteração não salva (`AvisoSairSemSalvar`). Sem a faixa:
   * ícone de alerta âmbar e título na mesma linha, no corpo. O confirmar é o perigo discreto (texto vermelho, sem fundo,
   * lixeira) à esquerda, longe de "Continuar editando" e da ação principal, à direita; no estreito, tudo empilhado na
   * largura toda: principal, cancelar e, separado, o confirmar. O foco abre na principal (sem ela, no cancelar) e o Tab
   * segue a ordem que se vê.
   */
  variante?: 'saida';
  /** Só na `saida`: por que a ação principal falhou, dentro da janela (ela fica aberta). */
  erro?: string | null;
  /** Folha por cima da qual o diálogo deve aparecer, quando ele não está dentro dela (ex.: o "Sair sem salvar?" da guarda). */
  portal?: PortalDaFolhaValor;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}

/**
 * Confirmação na própria tela. Nada de `alert()`/`confirm()` do navegador nem `Alert.alert` (não funciona na web).
 * Para o leitor de tela é um `alertdialog` com o título como nome; ao fechar, o foco volta a quem abriu.
 * Visual de bloco (passo 1 da atualização visual, 30/10): borda do bloco e o título numa faixa `superficie3` com a linha
 * de 3 px embaixo, como o topo da `Folha`; a pergunta e os botões ficam no corpo. O botão destrutivo leva ícone (D10 de
 * `docs/planos/auditoria-cores.md`): com a marca vermelha ele e o primário ficam da mesma cor, e a forma é que os distingue.
 */
export function PainelConfirmacao(props: Props) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const focoAnterior = useRef<HTMLElement | null>(null);
  // Com uma Folha aberta o diálogo vai para o portal dela; no da raiz ficaria escondido atrás do Modal. Desenhado fora da
  // Folha que o abriu (irmão dela no JSX), vale a do topo (22/12: a pergunta das fotos antigas abria atrás da janela).
  const portalDeQuemContem = usePortalDaFolha();
  const portalDoTopo = usePortalDaFolhaDoTopo(props.visivel && !props.portal && !portalDeQuemContem);
  const portal = props.portal ?? portalDeQuemContem ?? portalDoTopo;
  useConfirmacaoPorCima(props.visivel, portal?.nome, props.aoCancelar);
  const saida = props.variante === 'saida';
  const estreito = width < LARGURA_MENU_LATERAL;
  const principal = useRef<View>(null);
  const cancelar = useRef<View>(null);
  // Na `saida`, a ação principal fica desabilitada enquanto salva e o navegador tira o foco dela; se falhar (a janela
  // continua aberta), o foco volta para ela: quem usa teclado não se perde.
  const carregando = !!props.acaoPrincipal?.carregando;
  const carregavaAntes = useRef(false);
  useEffect(() => {
    if (saida && props.visivel && Platform.OS === 'web' && carregavaAntes.current && !carregando) principal.current?.focus();
    carregavaAntes.current = carregando;
  }, [saida, props.visivel, carregando]);
  return (
    <AlertDialog style={{position:'absolute'}} open={props.visivel} onOpenChange={(aberto) => { if (!aberto) props.aoCancelar(); }}>
      <AlertDialogContent aoFechar={props.aoCancelar} portalHost={portal?.nome} container={portal?.elemento}
        role="alertdialog"
        aria-modal
        aria-label={props.titulo}
        accessibilityViewIsModal
        onOpenAutoFocus={(evento) => {
          if (Platform.OS !== 'web') return;
          focoAnterior.current = document.activeElement as HTMLElement;
          if (!saida) return;
          evento.preventDefault();
          (principal.current ?? cancelar.current)?.focus();
        }}
        onCloseAutoFocus={evento => { if (Platform.OS === 'web' && focoAnterior.current?.isConnected) { evento.preventDefault(); focoAnterior.current.focus(); } }}
        style={[estilos.painel, props.acaoPrincipal && estilos.painelLargo, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
          {saida ? <CorpoDaSaida painel={props} estreito={estreito} principal={principal} cancelar={cancelar} /> : <>
          <View style={[estilos.faixa, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
            <AlertDialogTitle style={[ESTILOS_TEXTO.bloco, { color: cores.texto }]}>{props.titulo}</AlertDialogTitle>
          </View>
          <View style={estilos.corpo}>
            {props.mensagem ? <AlertDialogDescription style={[ESTILOS_TEXTO.suave, {color:cores.textoSuave}]}>{props.mensagem}</AlertDialogDescription> : null}
            {props.children}
            {/* Mesmo rodapé da `Folha`: Cancelar e a ação à direita; no celular em coluna, a ação em cima e cheia. O motivo
                fica colado sob a ação, alinhado à direita (o `Botao` o põe; antes ficava solto embaixo da linha). */}
            <View style={estilos.botoes}><RodapeDeAcoes empilhar={estreito}>
              <AlertDialogCancel style={[estilos.cancelar, { borderColor: cores.bordaCampo }]}>
                <Texto style={estilos.textoCancelar}>{props.rotuloCancelar ?? 'Cancelar'}</Texto>
              </AlertDialogCancel>
              <Botao
                rotulo={props.rotuloConfirmar}
                tipo={props.perigo ? 'perigo' : props.acaoPrincipal ? 'secundario' : 'primario'}
                Icone={props.perigo ? TriangleAlert : undefined}
                carregando={props.carregando}
                desabilitado={props.desabilitado}
                rotuloAcessivel={props.desabilitado && props.motivo ? `${props.rotuloConfirmar}. ${props.motivo}` : undefined}
                motivo={props.motivo}
                aoTocar={props.aoConfirmar}
              />
              {props.acaoPrincipal ? <Botao rotulo={props.acaoPrincipal.rotulo} tipo="primario" carregando={props.acaoPrincipal.carregando} aoTocar={props.acaoPrincipal.aoTocar} /> : null}
            </RodapeDeAcoes></View>
          </View>
          </>}
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** O corpo da variante `saida`: título com o alerta, a mensagem, o que vier dentro (o erro do salvar) e os dois grupos. */
function CorpoDaSaida({ painel: props, estreito, principal, cancelar }: { painel: Props; estreito: boolean; principal: RefObject<View | null>; cancelar: RefObject<View | null> }) {
  const { cores } = useTema();
  const sair = <BotaoDeDescartar rotulo={props.rotuloConfirmar} cheio={estreito} aoTocar={props.aoConfirmar} />;
  const continuar = <Botao ref={cancelar} rotulo={props.rotuloCancelar ?? 'Cancelar'} tipo="secundario" cheio={estreito} aoTocar={props.aoCancelar} />;
  const acao = props.acaoPrincipal;
  const salvar = acao ? <Botao ref={principal} rotulo={acao.rotulo} cheio={estreito} carregando={acao.carregando} aoTocar={acao.aoTocar} /> : null;
  return (
    <View style={estilos.corpoDaSaida}>
      <View style={estilos.tituloDaSaida}>
        <View aria-hidden style={estilos.iconeDoTitulo}><TriangleAlert size={22} color={cores.atencao} strokeWidth={2.25} /></View>
        <AlertDialogTitle style={[ESTILOS_TEXTO.bloco, estilos.textoDoTitulo, { color: cores.texto }]}>{props.titulo}</AlertDialogTitle>
      </View>
      {props.mensagem ? <AlertDialogDescription style={[ESTILOS_TEXTO.suave, { color: cores.textoSuave }]}>{props.mensagem}</AlertDialogDescription> : null}
      {props.children}
      {props.erro ? <MensagemDeErro erro={props.erro} /> : null}
      {/* A ordem no código é a do Tab: a mesma que se vê nas duas larguras (nada de `*-reverse`). */}
      {estreito ? (
        <View style={estilos.pilhaDaSaida}>
          {salvar}
          {continuar}
          <View style={estilos.separacaoDoPerigo}>{sair}</View>
        </View>
      ) : (
        <View style={estilos.linhaDaSaida}>
          {sair}
          <View style={estilos.grupoDaDireita}>{continuar}{salvar}</View>
        </View>
      )}
    </View>
  );
}

/**
 * "Sair sem salvar" discreto: rótulo e lixeira em `perigo`, sem fundo e sem contorno (não compete com "Salvar e sair");
 * mouse em cima ou apertado, o fundo `perigoSuave` do perigo tonal. Mesma caixa (44 px, `RAIO_CONTROLE`) do `Botao`.
 */
function BotaoDeDescartar({ rotulo, cheio, aoTocar }: { rotulo: string; cheio: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Button variant="ghost" accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar}
      style={(estado) => [estilos.descartar, cheio && estilos.cheio, { backgroundColor: sobre(estado) ? cores.perigoSuave : 'transparent' }]}>
      <View style={estilos.linhaDoDescartar}>
        <Trash2 size={18} color={cores.perigo} strokeWidth={2} />
        <Texto numberOfLines={2} style={[estilos.rotuloDoDescartar, { color: cores.perigo }]}>{rotulo}</Texto>
      </View>
    </Button>
  );
}

const estilos = StyleSheet.create({
  painel: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderRadius: RAIO,
    overflow: 'hidden',
    padding: 0,
    gap: 0,
  },
  // Com a 3ª ação ("Salvar e sair") os botões não cabem em 480 px e o rodapé quebrava em duas linhas.
  painelLargo: { maxWidth: 600 },
  faixa: { paddingHorizontal: espaco(2.5), paddingVertical: espaco(1.5), borderBottomWidth: LINHA_DA_FAIXA },
  corpo: { padding: espaco(2.5), gap: espaco(1.5) },
  botoes: { marginTop: espaco(0.5) },
  cancelar: { minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, borderWidth: 1, paddingHorizontal: espaco(2), alignItems: 'center', justifyContent: 'center' },
  textoCancelar: { fontFamily: fontes.semi },
  corpoDaSaida: { padding: espaco(2.5), gap: espaco(1.5) },
  tituloDaSaida: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  iconeDoTitulo: { flexShrink: 0 },
  textoDoTitulo: { flex: 1 },
  // Entre grupos, o dobro do vão de dentro (8 → 16); o perigo fica longe da ação principal.
  linhaDaSaida: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2), marginTop: espaco(0.5) },
  grupoDaDireita: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  pilhaDaSaida: { gap: espaco(1), marginTop: espaco(0.5) },
  separacaoDoPerigo: { marginTop: espaco(1) },
  descartar: { minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 0 },
  cheio: { alignSelf: 'stretch' },
  linhaDoDescartar: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), maxWidth: '100%' },
  rotuloDoDescartar: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1, textAlign: 'center' },
});
