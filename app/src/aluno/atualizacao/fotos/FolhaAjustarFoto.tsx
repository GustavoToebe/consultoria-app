import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, EyeOff, Minus, Plus, RefreshCcw, RotateCcw, RotateCw, ShieldCheck, SquarePlus, Undo2,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  ajustePadrao,
  ehPadrao,
  geometriaNoFormato,
  girarAjuste,
  girarNoFormato,
  limitarAjuste,
  limitarCobrindo,
  textoDoZoom,
  zoomEm,
  zoomPorPasso,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Sentido,
  type Tamanho,
} from '../../../dominio/enquadramento';
import {
  desfazer, escalarTarja, FATOR_DO_TAMANHO, historicoVazio, moverTarjaPorTeclado, MAXIMO_DE_TARJAS, podeDesfazer, registrar, rotuloDaTarja,
  semTarja, tarjaNoCentro, trocarTarja, type Tarja,
} from '../../../dominio/tarjasDaFoto';
import { novoUid } from '../../../dominio/uid';
import { LinhaDoZoom } from '../../../fotos/ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto } from '../../../fotos/QuadroAjustavel';
import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, ESCURO, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { coresDoDesabilitado } from '../../../ui/desabilitado';
import { DicaDoBotao } from '../../../ui/DicaDoBotao';
import { Alerta } from '../../../ui/Estados';
import { Folha } from '../../../ui/Folha';
import { IconeBotao } from '../../../ui/IconeBotao';
import { sobre } from '../../../ui/sobre';
import { Texto } from '../../../ui/Texto';
import { useTeclado } from '../../../ui/usoWeb';
import type { Cobertura } from './aplicarAjuste';
import type { FotoEmAjuste } from './ControleDeFotos';
import { usePintorDeTarjas } from './PintorDeTarjas';
import { TarjasNaPrevia } from './TarjasNaPrevia';

/** Proporção do quadro antes de a foto dizer o tamanho dela (retrato, o comum das fotos de corpo). */
const PROPORCAO_INICIAL = 3 / 4;
/** PC (folha centralizada, altura pelo conteúdo): o que a folha gasta além da prévia (cabeçalho, rodapé, ferramentas). */
const FOLGA_DA_FOLHA = 330;
const ALTURA_MINIMA = 160;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';
/** Botões de um toque para a tarja escolhida (a alternativa ao arrasto, WCAG 2.5.7). */
const PASSOS_DA_TARJA: readonly { Icone: LucideIcon; nome: string; efeito: string; passo: (t: Tarja) => Tarja }[] = [
  { Icone: ArrowLeft, nome: 'Mover a tarja para a esquerda', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, -1, 0, false) },
  { Icone: ArrowUp, nome: 'Mover a tarja para cima', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 0, -1, false) },
  { Icone: ArrowDown, nome: 'Mover a tarja para baixo', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 0, 1, false) },
  { Icone: ArrowRight, nome: 'Mover a tarja para a direita', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 1, 0, false) },
  { Icone: Minus, nome: 'Diminuir a tarja', efeito: 'menor', passo: (t) => escalarTarja(t, 1 / FATOR_DO_TAMANHO) },
  { Icone: Plus, nome: 'Aumentar a tarja', efeito: 'maior', passo: (t) => escalarTarja(t, FATOR_DO_TAMANHO) },
];
const INSTRUCOES_DA_TARJA = 'Setas movem a tarja, com Shift andam mais; mais e menos mudam o tamanho; Delete remove; Ctrl+Z desfaz.';
export const TEXTO_DA_TARJA = 'A tarja é pintada aqui no aparelho e não é enviada.';

// shortcut: a dica do gesto vale uma vez por abertura do app (flag do módulo), não fica guardada no aparelho; guardar nas
// preferências se o Gustavo quiser que ela não volte depois de reabrir o app.
let dicaDoGestoVista = false;

interface Props {
  emAndamento: FotoEmAjuste | null;
  /** Nome da foto para o leitor ("Frente", ou o rótulo da pergunta). */
  rotulo: string;
  ocupado: boolean;
  /** Por que a foto não entrou (formato, tamanho, cobrir, subir): aparece logo embaixo da foto. */
  erro?: string | null;
  /** `cobertura` = as tarjas a pintar (só com a foto carregada); sem tarja, nula. */
  aoUsar: (tamanho: Tamanho | null, enquadramento: Enquadramento, cobertura: Cobertura | null) => void;
  aoTrocar: () => void;
  aoFechar: () => void;
  /** Quadro de medida própria (o cartão do treino), sempre coberto pela foto; sem ele, o quadro é a própria foto. */
  quadroFixo?: Tamanho;
  /** Só com `quadroFixo`: a partir de que fração da altura entram os textos por cima da foto (a prévia escurece ali). */
  inicioDosTextos?: number;
}

/**
 * "Ajustar foto" (envio da atualização; pedido 18 de 15/12): a foto em cima, no formato em que vai sair, ocupando o que
 * sobra (no celular a folha é tela cheia e nada rola), e as ferramentas embaixo, numa área de altura fixa. Linha 1: o zoom
 * (− deslizante + e a porcentagem). Linha 2: girar ↺ ↻, Restaurar, Cobrir área e Desfazer. "Cobrir área" liga o modo de
 * cobertura: arrastar na foto desenha uma tarja sólida (várias), que se move, muda de tamanho pelos cantos e sai pelo "×";
 * nesse modo a linha 1 vira os controles da tarja (sem gesto). Sem detecção automática: a pessoa decide o que cobrir.
 * "Usar foto" aplica o recorte e pinta as tarjas nos pixels no aparelho (`aplicarAjuste` + `usePintorDeTarjas`).
 * Monta de novo a cada foto (`chave`), no enquadramento original e sem tarja.
 */
/** Motivo do "Restaurar" desabilitado (Gustavo, 15/12): curto, só na dica do PC e no leitor; no celular nada escrito. */
const MOTIVO_JA_ORIGINAL = 'Já está no original';

export function FolhaAjustarFoto(props: Props) {
  const { emAndamento } = props;
  if (!emAndamento) return null;
  return <Conteudo key={emAndamento.chave} {...props} foto={emAndamento} />;
}

function Conteudo({ foto, rotulo, ocupado, erro, aoUsar, aoTrocar, aoFechar, quadroFixo, inicioDosTextos }: Props & { foto: FotoEmAjuste }) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const janelaBaixa = height < 500;
  const preencheJanela = width < LARGURA_MENU_LATERAL || janelaBaixa;
  const instrucoesId = useId();
  const instrucoesDaTarjaId = useId();
  const guias = useGuiasDoGesto();
  const pintor = usePintorDeTarjas();
  const [historico, setHistorico] = useState(historicoVazio);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [cobrindo, setCobrindo] = useState(false);
  const tarjas = historico.atual;
  const [ajuste, setAjuste] = useState<Enquadramento>(ajustePadrao());
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [palco, setPalco] = useState({ largura: 0, altura: 0 });
  const [anuncio, setAnuncio] = useState('');
  const [comDica, setComDica] = useState(!dicaDoGestoVista);

  const g = tamanho ? (quadroFixo ? { foto: tamanho, quadro: quadroFixo } : geometriaNoFormato(tamanho, ajuste.rotacao)) : null;
  const efetivo = !g ? ajustePadrao() : quadroFixo ? limitarCobrindo(ajuste, g.foto, quadroFixo) : limitarAjuste(ajuste, g);
  const quadro = quadroFixo ?? g?.quadro ?? { largura: PROPORCAO_INICIAL, altura: 1 };
  // Celular: o palco estica (`flex: 1`) e a foto cabe no que ele mede. PC: altura pela janela, como antes.
  const alturaDoPalco = preencheJanela ? palco.altura : Math.max(ALTURA_MINIMA, Math.round(height * 0.9) - FOLGA_DA_FOLHA);
  const escala = palco.largura > 0 && alturaDoPalco > 0 ? Math.min(palco.largura / quadro.largura, alturaDoPalco / quadro.altura) : 0;
  const caixa = { width: Math.max(1, Math.floor(quadro.largura * escala)), height: Math.max(1, Math.floor(quadro.altura * escala)) };
  const motivo = falhou ? 'A foto não carregou.' : !tamanho ? 'A foto ainda está carregando.' : undefined;
  const motivoDaTarja = motivo ?? (tarjas.length >= MAXIMO_DE_TARJAS ? `Chegou ao limite de ${MAXIMO_DE_TARJAS} tarjas.` : undefined);
  const escolhida = cobrindo ? tarjas.find((t) => t.id === selecionada) ?? null : null;

  const primeiroGesto = () => {
    dicaDoGestoVista = true;
    setComDica(false);
  };
  const avisarTexto = (texto: string) => {
    setAnuncio((a) => (a === texto ? `${texto} ` : texto));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  const mudar = (novo: Enquadramento, texto?: string) => {
    setAjuste(novo);
    primeiroGesto();
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) avisarTexto(texto);
  };
  const mudarTarjas = (novas: readonly Tarja[], texto?: string) => {
    setHistorico((h) => registrar(h, novas));
    primeiroGesto();
    if (texto) avisarTexto(texto);
  };
  const criar = (nova: Tarja) => {
    if (motivoDaTarja) {
      avisarTexto(motivoDaTarja);
      return;
    }
    const lista = [...tarjas, nova];
    mudarTarjas(lista, `${rotuloDaTarja(lista, nova)} adicionada`);
    setSelecionada(nova.id);
  };
  const alternarCobrir = () => {
    const ligar = !cobrindo;
    setCobrindo(ligar);
    if (!ligar) setSelecionada(null);
    avisarTexto(ligar ? 'Cobrir área ligado. Arraste na foto para desenhar uma tarja.' : 'Cobrir área desligado.');
  };
  // Depois de remover, o foco vai para a próxima tarja (ou a anterior) e, sem nenhuma, para "Cobrir área" (web).
  const focoDepoisDeRemover = useRef<string | null>(null);
  useEffect(() => {
    const alvo = focoDepoisDeRemover.current;
    if (!alvo || Platform.OS !== 'web') return;
    focoDepoisDeRemover.current = null;
    const no = alvo === 'cobrir' ? document.querySelector<HTMLElement>('[data-testid="cobrir-area"]') : document.getElementById(`tarja-${alvo}`);
    no?.focus();
  });
  const remover = (id: string) => {
    const restantes = semTarja(tarjas, id);
    const indice = tarjas.findIndex((t) => t.id === id);
    const proxima = restantes[indice] ?? restantes[indice - 1] ?? null;
    mudarTarjas(restantes, 'Tarja removida');
    setSelecionada(proxima?.id ?? null);
    focoDepoisDeRemover.current = proxima?.id ?? 'cobrir';
  };
  const voltar = () => {
    if (!podeDesfazer(historico)) return false;
    setHistorico(desfazer);
    avisarTexto('Tarja desfeita');
    return true;
  };
  // Ctrl+Z (Cmd+Z) desfaz a última mudança das tarjas, com o foco em qualquer lugar da folha.
  useTeclado(true, ({ key, ctrl, shift, alt }) => (!ocupado && ctrl && !shift && !alt && key.toLowerCase() === 'z' ? voltar() : false));

  const girar = (sentido: Sentido) => {
    if (g) mudar(quadroFixo ? girarAjuste(efetivo, g, sentido) : girarNoFormato(efetivo, g.foto, sentido), 'Foto girada');
  };
  // O quadro gira com a foto (aqui o quadro é a própria foto): o giro do teclado (`[`/`]`) passa pela mesma conta.
  const doQuadro = (novo: Enquadramento, texto?: string) => {
    if (tamanho && novo.rotacao !== efetivo.rotacao && !ehPadrao(novo)) {
      girar((novo.rotacao - efetivo.rotacao + 360) % 360 === 90 ? 'direita' : 'esquerda');
      return;
    }
    mudar(novo, texto);
  };

  const dicaDoGesto = cobrindo
    ? 'Arraste na foto para desenhar uma tarja'
    : Platform.OS === 'web' && !preencheJanela ? 'Arraste para enquadrar · roda do mouse aproxima' : 'Arraste para enquadrar · pinça para aproximar';
  const aguarde = 'Aguarde a foto ficar pronta.';
  const usar = (
    <Botao rotulo="Usar foto" carregando={ocupado} cheio={preencheJanela || undefined}
      desabilitado={tarjas.length > 0 && !tamanho} motivo="A foto precisa carregar para a tarja ser aplicada."
      aoTocar={() => aoUsar(tamanho, efetivo, tarjas.length ? { tarjas, pintar: pintor.pintar } : null)} />
  );
  const trocar = foto.podeTrocar
    ? <Botao rotulo="Trocar foto" tipo="secundario" cheio={preencheJanela || undefined} desabilitado={ocupado} motivo={aguarde} aoTocar={aoTrocar} />
    : null;

  return (
    <Folha visivel titulo="Ajustar foto" telaCheiaNoCelular telaCheiaNaJanela={janelaBaixa} corpoQuePreenche aoFechar={() => { if (!ocupado) aoFechar(); }}
      rodape={preencheJanela
        // As duas ações lado a lado também no celular (o rodapé empilharia).
        ? <View style={estilos.rodape}>{trocar ? <View style={estilos.metade}>{trocar}</View> : null}<View style={estilos.metade}>{usar}</View></View>
        : <>{trocar}{usar}</>}>
      <View style={[estilos.corpo, preencheJanela && estilos.preenche]} aria-busy={ocupado || undefined}>
        <View testID="palco-da-foto" style={[estilos.palco, preencheJanela ? estilos.preenche : { height: alturaDoPalco }]}
          onLayout={({ nativeEvent: { layout } }) => {
            const largura = Math.floor(layout.width);
            const altura = Math.floor(layout.height);
            if (largura > 0 && altura > 0) setPalco((anterior) =>
              anterior.largura === largura && anterior.altura === altura ? anterior : { largura, altura });
          }}>
          {escala > 0 ? (
            // Fundo escuro fixo, sem borda em volta da foto (só a tarja selecionada tem contorno).
            <View testID="moldura-da-foto" style={[estilos.moldura, { ...caixa, backgroundColor: ESCURO.fundo }]}>
              <QuadroAjustavel
                chave={foto.chave}
                endereco={foto.uri}
                descricao={`Foto: ${rotulo}`}
                rotuloDaData={rotulo}
                nome={`Enquadrar a foto: ${rotulo}`}
                estilo={{ left: 0, top: 0, ...caixa }}
                quadro={quadro}
                outrosQuadros={[]}
                ajuste={efetivo}
                escolhida
                marcarEscolhida={false}
                instrucoesId={instrucoesId}
                arrastoLivre
                aoAjustar={doQuadro}
                aoCarregar={(estado) => {
                  if (estado === 'erro') setFalhou(true);
                  else setTamanho(estado);
                }}
                aoEscolher={() => undefined}
                aoAtivar={(ativo) => {
                  if (ativo) primeiroGesto();
                  guias.aoAtivar(ativo);
                }}
              />
              {quadroFixo && inicioDosTextos != null ? (
                <View pointerEvents="none" testID="lugar-dos-textos" style={[estilos.lugarDosTextos, { top: Math.round(caixa.height * inicioDosTextos) }]}>
                  <Texto variante="pequeno" style={estilos.textoDaDica}>Textos do cartão</Texto>
                </View>
              ) : null}
              {guias.visiveis ? <GuiasDoEnquadramento tipo="tercos" /> : null}
              <TarjasNaPrevia tarjas={tarjas} caixa={caixa} editavel={cobrindo && !ocupado && !motivo} selecionada={selecionada}
                instrucoesId={instrucoesDaTarjaId}
                aoSelecionar={setSelecionada}
                aoMudar={(t, texto) => mudarTarjas(trocarTarja(tarjas, t), texto)}
                aoRemover={remover}
                aoCriar={criar} />
              {comDica || (cobrindo && !tarjas.length) ? (
                <View pointerEvents="none" style={estilos.lugarDaDica}>
                  <View style={estilos.dica}>
                    <Texto variante="pequeno" style={estilos.textoDaDica} numberOfLines={2}>{dicaDoGesto}</Texto>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {erro ? <Alerta tom="perigo" texto={erro} /> : null}
        {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES}</Texto></View> : null}
        {Platform.OS === 'web' ? <View nativeID={instrucoesDaTarjaId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES_DA_TARJA}</Texto></View> : null}
        <View style={estilos.ferramentas}>
          {!cobrindo ? (
            <LinhaDoZoom zoom={efetivo.zoom} minimo={1} maximo={ZOOM_MAXIMO} motivo={motivo}
              aoZoom={(z) => { if (g) mudar(zoomEm(efetivo, g, z)); }}
              aoPasso={(d) => { if (g) { const novo = zoomPorPasso(efetivo, g, d); mudar(novo, `Zoom ${textoDoZoom(novo.zoom)}`); } }}
              aoMexer={guias.aoAtivar} />
          ) : escolhida ? (
            // Sem arrastar (WCAG 2.5.7): mover e mudar o tamanho da tarja escolhida com um toque. Só com uma escolhida.
            <View style={estilos.linha} testID="controles-da-tarja">
              {PASSOS_DA_TARJA.map(({ Icone, nome, efeito, passo }) => (
                <IconeBotao key={nome} Icone={Icone} rotulo={nome} moldura desabilitado={ocupado} motivo={aguarde}
                  aoTocar={() => mudarTarjas(trocarTarja(tarjas, passo(escolhida)), `${rotuloDaTarja(tarjas, escolhida)} ${efeito}`)} />
              ))}
            </View>
          ) : (
            <View style={estilos.linha}>
              <Botao rotulo="Adicionar tarja" tipo="secundario" tamanho="pequeno" Icone={SquarePlus}
                desabilitado={!!motivoDaTarja || ocupado} motivo={motivoDaTarja}
                aoTocar={() => criar(tarjaNoCentro(novoUid(), quadro.largura / quadro.altura))} />
              <Texto variante="pequeno" cor="suave" style={estilos.flexivel}>Ou arraste na foto.</Texto>
            </View>
          )}
          <View style={estilos.linha}>
            <Ferramenta Icone={RotateCcw} rotulo="Esquerda" nome="Girar à esquerda" motivo={motivo} aoTocar={() => girar('esquerda')} />
            <Ferramenta Icone={RotateCw} rotulo="Direita" nome="Girar à direita" motivo={motivo} aoTocar={() => girar('direita')} />
            <Ferramenta Icone={RefreshCcw} rotulo="Restaurar" nome="Restaurar enquadramento" comDica
              motivo={motivo ?? (ehPadrao(efetivo) ? MOTIVO_JA_ORIGINAL : undefined)} aoTocar={() => mudar(ajustePadrao(), 'Enquadramento restaurado')} />
            <Ferramenta Icone={EyeOff} rotulo="Cobrir área" nome="Cobrir área" testID="cobrir-area" ligada={cobrindo}
              motivo={motivo ?? (ocupado ? aguarde : undefined)} aoTocar={alternarCobrir} />
            <Ferramenta Icone={Undo2} rotulo="Desfazer" nome="Desfazer a última mudança da tarja"
              motivo={ocupado ? aguarde : podeDesfazer(historico) ? undefined : 'Nenhuma tarja para desfazer.'} aoTocar={voltar} />
          </View>
          <View style={estilos.linhaDaTarja}>
            <ShieldCheck size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
            <Texto variante="pequeno" cor="suave" style={estilos.flexivel} numberOfLines={2}>{TEXTO_DA_TARJA}</Texto>
          </View>
        </View>
        {pintor.elemento}
        <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
      </View>
    </Folha>
  );
}

/**
 * Botão de ferramenta: ícone com rótulo curto embaixo, as cinco na mesma linha. Desabilitado com `motivo` (cinza; o motivo
 * vai só para o leitor e, no PC, para a dica de "Restaurar", nunca escrito na tela). `ligada` = o modo "Cobrir área",
 * com a seleção invertida do sistema e `aria-pressed`.
 */
function Ferramenta({ Icone, rotulo, nome, motivo, ligada, comDica, testID, aoTocar }: {
  Icone: LucideIcon; rotulo: string; nome: string; motivo?: string; ligada?: boolean; comDica?: boolean; testID?: string; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const desabilitado = !!motivo;
  const cinza = coresDoDesabilitado(cores);
  const cor = desabilitado ? cinza.texto : ligada ? cores.fundo : cores.texto;
  const botao = (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={nome} accessibilityHint={motivo}
      accessibilityState={{ disabled: desabilitado, selected: ligada }}
      {...(ligada === undefined ? {} : ({ 'aria-pressed': ligada } as object))}
      disabled={desabilitado} onPress={aoTocar}
      style={(estado) => [estilos.ferramenta, {
        backgroundColor: ligada ? cores.texto : sobre(estado) && !desabilitado ? cores.superficie3 : 'transparent',
      }]}>
      <Icone size={20} color={cor} strokeWidth={2} aria-hidden />
      <Texto style={[estilos.rotuloDaFerramenta, { color: cor }]} numberOfLines={2}>{rotulo}</Texto>
    </Pressable>
  );
  if (!comDica) return <View style={estilos.flexivel}>{botao}</View>;
  return <View style={[estilos.flexivel, estilos.centro]}><DicaDoBotao rotulo={nome} motivo={motivo}>{() => botao}</DicaDoBotao></View>;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  preenche: { flex: 1, minHeight: 0 },
  palco: { alignItems: 'center', justifyContent: 'center' },
  moldura: { position: 'relative', overflow: 'hidden', maxWidth: '100%', maxHeight: '100%' },
  // O lugar dos textos do cartão: o mesmo preto translúcido do degradê, para a pessoa não ficar atrás deles.
  lugarDosTextos: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: espaco(1), backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  lugarDaDica: { position: 'absolute', left: 0, right: 0, bottom: espaco(1), alignItems: 'center', paddingHorizontal: espaco(1) },
  // Pílula escura fixa sobre a foto (como a prévia do vídeo): legível em foto clara e escura, em qualquer tema.
  dica: { backgroundColor: ESCURO.fundo, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), maxWidth: '100%' },
  textoDaDica: { color: ESCURO.texto, textAlign: 'center' },
  ferramentas: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE },
  linhaDaTarja: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  flexivel: { flex: 1, minWidth: 0 },
  centro: { alignItems: 'center' },
  ferramenta: { minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2, paddingVertical: espaco(0.5) },
  rotuloDaFerramenta: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  rodape: { flexDirection: 'row', gap: espaco(1), alignSelf: 'stretch' },
  metade: { flex: 1 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
