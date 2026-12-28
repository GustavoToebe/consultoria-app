import { PortalHost } from '@rn-primitives/portal';
import { Check, ChevronRight, MessageSquare, Play, Undo2, X } from 'lucide-react-native';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ConteudoMobilidadeApi } from '../../api/tipos';
import { segundosDaDose } from '../../dominio/doseEmTempo';
import { dataCurta } from '../../dominio/formatos';
import { passosDaMobilidade, primeiroQueFalta, proximoPasso, type PassoDaMobilidade } from '../../dominio/mobilidadePassoAPasso';
import { useFocoDoDialogo } from '../../fotos/VisualizadorDeFotos';
import { semPapelNoModal } from '../../ui/Folha';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useMargemDaJanela } from '../../ui/FaixaDeAtualizacao';
import { useFolhaNoHistorico } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useTelaAcesa } from '../useTelaAcesa';
import { FimDaMobilidade } from './FimDaMobilidade';
import { RelogioDoPasso } from './RelogioDoPasso';
import { VideoDaMobilidade } from './VideoDaMobilidade';

/** Logo depois de trocar de item, "Desmarcar" ainda não vale: o segundo toque de quem tocou em "Feito, próximo" cairia nele. */
const ESPERA_DO_DESMARCAR_MS = 600;
const instante = () => Date.now();

/**
 * O passo a passo da mobilidade: tela cheia por cima da lista (que continua montada, no mesmo ponto), um exercício por vez. O
 * dia é o que estava aberto ao começar. "Feito, próximo" grava na hora pelo mesmo `marcar` da lista; no item já feito o botão
 * é "Próximo", com "Desmarcar" ao lado. Fechar (X, Esc, voltar do Android e do navegador) não perde nada.
 */
export function PassoAPasso({ conteudo, data, hoje, datas, inicio, feitos, comAlgoFeito, marcar, temTreino, aoSair, aoFechar }: {
  conteudo: ConteudoMobilidadeApi;
  data: string;
  hoje: string;
  datas: readonly string[];
  /** O item em que abre; sem ele, o primeiro que falta (ou o fim, com tudo feito). */
  inicio?: string;
  feitos: ReadonlySet<string>;
  comAlgoFeito: (data: string) => boolean;
  marcar: (item: PassoDaMobilidade, feito: boolean) => Promise<boolean>;
  temTreino: boolean;
  aoSair: () => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const margem = useMargemDaJanela();
  const passos = passosDaMobilidade(conteudo);
  // `null` = o fim.
  const [indice, setIndice] = useState<number | null>(() => {
    const pedido = inicio ? passos.findIndex((p) => p.uid === inicio) : -1;
    return pedido >= 0 ? pedido : primeiroQueFalta(passos, feitos);
  });
  const [soOsQueFaltam, setSoOsQueFaltam] = useState(false);
  const [gravando, setGravando] = useState(false);
  // A trava do toque duplo é por ref: o segundo toque chega antes do redesenho que desliga o botão.
  const ocupado = useRef(false);
  const trocouEm = useRef(0);

  const portal = useId();
  useTelaAcesa();
  useFolhaNoHistorico(aoFechar, { nome: portal, elemento: null });
  useFocoDoDialogo();

  const passo = indice === null ? null : passos[indice];
  const irPara = (i: number | null) => { trocouEm.current = instante(); setIndice(i); };
  const gravar = async (item: PassoDaMobilidade, feito: boolean) => {
    if (ocupado.current) return false;
    ocupado.current = true;
    setGravando(true);
    const ok = await marcar(item, feito);
    ocupado.current = false;
    setGravando(false);
    return ok;
  };
  const avancar = (jaFeitos: ReadonlySet<string>) => { if (indice !== null) irPara(proximoPasso(passos, indice, jaFeitos, soOsQueFaltam)); };
  const feitoEProximo = async () => {
    if (passo && await gravar(passo, true)) avancar(new Set([...feitos, passo.uid]));
  };
  const voltar = () => { if (indice) irPara(indice - 1); else aoFechar(); };

  // Janela larga ou baixa (celular deitado): os botões numa fila só, para sobrar altura para o exercício.
  const largo = width >= LARGURA_MENU_LATERAL;
  const emFila = largo || height < 480;
  const rodape = (botoes: ReactNode) => (
    <View style={[estilos.rodape, { borderTopColor: cores.divisor, backgroundColor: cores.fundo }]}><View style={estilos.botoes}>{botoes}</View></View>
  );
  const feito = !!passo && feitos.has(passo.uid);
  const seguinte = indice === null ? null : proximoPasso(passos, indice, feitos, soOsQueFaltam);

  return (
    <Modal ref={semPapelNoModal} visible animationType="none" onRequestClose={aoFechar}>
      <View role="dialog" aria-modal aria-label="Passo a passo da mobilidade" accessibilityViewIsModal testID="passo-a-passo"
        style={[estilos.raiz, { backgroundColor: cores.fundo, paddingTop: margem.top, paddingBottom: margem.bottom }]}>
        <View style={estilos.topo}>
          <View {...({ dataSet: { fecharVisualizador: 'sim' } } as object)}><IconeBotao Icone={X} rotulo="Fechar" aoTocar={aoFechar} moldura /></View>
          <View style={estilos.posicao}>
            {passo ? <Texto numerico aria-hidden style={estilos.negrito}>{indice! + 1} de {passos.length}{data === hoje ? '' : ` · ${dataCurta(data)}`}</Texto> : null}
            {/* Ao trocar de item o leitor de tela ouve onde está, o exercício, a dose e se já foi feito. */}
            <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">
              {passo ? [`${indice! + 1} de ${passos.length}`, passo.nome, passo.dose, feito ? 'feito' : null].filter(Boolean).join(', ') : ''}
            </Texto>
          </View>
          <View style={estilos.contrapeso} />
        </View>
        {passo ? (
          <>
            <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={estilos.barrinhas}>
              {passos.map((p, i) => (
                <View key={p.uid} style={[estilos.barrinha, { backgroundColor: i === indice ? cores.texto : feitos.has(p.uid) ? cores.sucesso : cores.superficie3 }]} />
              ))}
            </View>
            <Exercicio key={passo.uid} passo={passo} feito={feito} largo={largo} />
            {rodape(
              <>
                <Texto numberOfLines={1} variante="suave">
                  {seguinte === null ? 'Este é o último.' : <>A seguir: <Texto style={estilos.negrito}>{passos[seguinte].nome}</Texto></>}
                </Texto>
                <View style={emFila ? estilos.fila : estilos.pilha}>
                  <View style={[estilos.fila, emFila ? estilos.dobro : null]}>
                    {feito
                      ? <Botao rotulo="Próximo" tipo="acaoCheia" cheio Icone={ChevronRight} style={estilos.dobro} aoTocar={() => avancar(feitos)} />
                      : <Botao rotulo="Feito, próximo" tipo="acaoCheia" cheio Icone={Check} style={estilos.dobro} carregando={gravando} aoTocar={() => void feitoEProximo()} />}
                    {feito ? (
                      <Botao rotulo="Desmarcar" tipo="secundario" Icone={Undo2} style={estilos.metade} aoTocar={() => {
                        if (instante() - trocouEm.current > ESPERA_DO_DESMARCAR_MS) void gravar(passo, false);
                      }} />
                    ) : null}
                  </View>
                  <View style={[estilos.fila, emFila ? estilos.metade : null]}>
                    <Botao rotulo="Voltar" tipo="secundario" style={estilos.metade} aoTocar={voltar} />
                    {feito ? null : <Botao rotulo="Pular" tipo="secundario" style={estilos.metade} aoTocar={() => avancar(feitos)} />}
                  </View>
                </View>
              </>,
            )}
          </>
        ) : (
          <FimDaMobilidade conteudo={conteudo} passos={passos} data={data} hoje={hoje} datas={datas} feitos={feitos} comAlgoFeito={comAlgoFeito}
            temTreino={temTreino} aoSair={aoSair} aoVoltar={aoFechar} rodape={rodape}
            aoFazerOsQueFaltam={() => { setSoOsQueFaltam(true); irPara(primeiroQueFalta(passos, feitos)); }} />
        )}
        {/* O aviso (`ui/Aviso`) de quem falhou ao gravar aparece dentro deste Modal no celular. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none"><PortalHost name={portal} /></View>
      </View>
    </Modal>
  );
}

/** O item na tela: o vídeo primeiro ou, com dose em tempo, o relógio (e o vídeo num botão, para o relógio ficar à vista). */
function Exercicio({ passo, feito, largo }: { passo: PassoDaMobilidade; feito: boolean; largo: boolean }) {
  const { cores } = useTema();
  const rolagem = useRef<ScrollView>(null);
  const [comVideo, setComVideo] = useState(false);
  const segundos = segundosDaDose(passo.dose);
  const centro = segundos !== null;
  const video = passo.video ? <VideoDaMobilidade url={passo.video} nome={passo.nome} /> : null;
  const textos = (
    <View style={[estilos.textos, centro ? estilos.centrado : null]}>
      <Texto variante="suave" style={centro ? estilos.textoCentrado : null}>{passo.bloco}</Texto>
      <Texto variante="titulo" nivel={1} style={centro ? estilos.textoCentrado : null}>{passo.nome}</Texto>
      {passo.dose ? <Texto numerico style={[estilos.dose, centro ? estilos.textoCentrado : null]}>{passo.dose}</Texto> : null}
      {feito ? (
        <View style={estilos.feito}><Check size={18} color={cores.sucesso} strokeWidth={3} aria-hidden /><Texto cor={cores.sucesso} style={estilos.negrito}>Feito</Texto></View>
      ) : null}
    </View>
  );
  const observacao = passo.observacao ? (
    <View style={[estilos.observacao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <MessageSquare size={18} color={cores.textoSuave} aria-hidden />
      <Texto variante="suave" style={estilos.corrido}>{passo.observacao}</Texto>
    </View>
  ) : null;
  const lado = largo && !centro && !!video;
  return (
    <ScrollView ref={rolagem} style={estilos.area} contentContainerStyle={[estilos.conteudo, lado ? estilos.conteudoLargo : null, largo ? estilos.noMeio : null]}>
      {centro ? (
        <>
          {textos}
          <RelogioDoPasso segundos={segundos} />
          {observacao}
          {video && !comVideo ? <Botao rotulo="Ver vídeo" tipo="secundario" Icone={Play} style={estilos.botaoCentrado} aoTocar={() => setComVideo(true)} /> : null}
          {/* Abre embaixo, sem tirar o relógio do lugar: a tela desce até ele. */}
          {comVideo ? <View onLayout={() => rolagem.current?.scrollToEnd({ animated: false })}>{video}</View> : null}
        </>
      ) : lado ? (
        <View style={estilos.colunas}>
          <View style={estilos.dobro}>{video}</View>
          <View style={[estilos.dobro, estilos.pilhaDeTextos]}>{textos}{observacao}</View>
        </View>
      ) : <>{video}{textos}{observacao}</>}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  posicao: { flex: 1, alignItems: 'center' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  contrapeso: { width: ALVO_TOQUE },
  negrito: { fontFamily: fontes.semi },
  barrinhas: { flexDirection: 'row', gap: espaco(0.5), paddingHorizontal: espaco(2), paddingBottom: espaco(1) },
  barrinha: { flex: 1, height: 4, borderRadius: 2 },
  area: { flex: 1 },
  conteudo: { flexGrow: 1, gap: espaco(2), width: '100%', maxWidth: 640, alignSelf: 'center', padding: espaco(2) },
  conteudoLargo: { maxWidth: 1200 },
  noMeio: { justifyContent: 'center' },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(4) },
  pilhaDeTextos: { gap: espaco(2) },
  textos: { gap: espaco(0.5) },
  centrado: { alignItems: 'center' },
  botaoCentrado: { alignSelf: 'center' },
  textoCentrado: { textAlign: 'center' },
  dose: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 30, marginTop: espaco(0.5) },
  feito: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), marginTop: espaco(0.5) },
  observacao: { flexDirection: 'row', gap: espaco(1.25), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.75) },
  corrido: { flex: 1, maxWidth: LARGURA_TEXTO_CORRIDO },
  rodape: { borderTopWidth: 1, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  botoes: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: espaco(1) },
  pilha: { gap: espaco(1) },
  fila: { flexDirection: 'row', gap: espaco(1) },
  dobro: { flex: 1.4, minWidth: 0 },
  metade: { flex: 1, minWidth: 0 },
});
