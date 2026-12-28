import { Image } from 'expo-image';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Undo2 } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import type { FotoDaLinha } from '../../api/tipos';
import { desgirarPonto, girarPonto, marcasServem, moverPonto, textoDaReferencia, type Marcas } from '../../dominio/alinhamento';
import { rotuloDaData, type ImagemDaComparacao } from '../../dominio/comparacaoDeFotos';
import { fotoGirada, type Ponto, type Rotacao, type Tamanho } from '../../dominio/enquadramento';
import { useTema } from '../../tema/TemaProvider';
import { CAMADA_DA_FOTO, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { useEnderecoDoBlob } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';

type Qual = keyof Marcas;
const OUTRO: Record<Qual, Qual> = { pescoco: 'referencia', referencia: 'pescoco' };
const NUMERO: Record<Qual, string> = { pescoco: '1', referencia: '2' };
const NOME: Record<Qual, string> = { pescoco: 'Pescoço', referencia: 'Umbigo ou cós' };
const FORA_DE_ORDEM = 'O ponto 2 precisa ficar abaixo do pescoço.';
const INSTRUCOES = 'Setas movem o ponto, com Shift andam mais. Enter confirma. Esc sai sem alinhar.';

/** Marcador do ponto na tela, e a distância do dedo em que tocar pega um ponto já posto em vez de marcar outro. */
const MARCADOR = 28;
const ALCANCE = 28;
const LUPA = 120;
const AUMENTO = 2.5;
const LARGURA_DO_PAINEL = 320;
/** O que a folha centralizada gasta além do corpo, e a altura do corpo em monitor alto. */
const FORA_DO_CORPO = 200;
const ALTURA_MAXIMA = 760;
const ALTURA_MINIMA = 280;

const SETAS = [
  { Icone: ArrowLeft, nome: 'para a esquerda', x: -1, y: 0 },
  { Icone: ArrowUp, nome: 'para cima', x: 0, y: -1 },
  { Icone: ArrowDown, nome: 'para baixo', x: 0, y: 1 },
  { Icone: ArrowRight, nome: 'para a direita', x: 1, y: 0 },
] as const;

/** Os dois pontos da foto da vez, como ela aparece na tela (já girada). `feito` = a pessoa marcou ou confirmou. */
interface Passo {
  pontos: Marcas;
  feito: Record<Qual, boolean>;
  ativo: Qual;
}

const MEIO: Ponto = { x: 0.5, y: 0.5 };
const passoVazio = (): Passo => ({ pontos: { pescoco: MEIO, referencia: MEIO }, feito: { pescoco: false, referencia: false }, ativo: 'pescoco' });
const trocarPonto = (p: Passo, qual: Qual, ponto: Ponto): Passo => ({ ...p, ativo: qual, pontos: { ...p.pontos, [qual]: ponto } });
/** Marcou: segue sozinho para o ponto que falta. */
const confirmarPonto = (p: Passo, qual: Qual): Passo => ({ ...p, feito: { ...p.feito, [qual]: true }, ativo: p.feito[OUTRO[qual]] ? qual : OUTRO[qual] });

/**
 * "Alinhar corpos": uma foto por vez e inteira (o recorte da prévia pode esconder o pescoço), com dois toques: pescoço e umbigo
 * (ou cós do short). Os pontos se arrastam com a lupa, andam pelas setas do teclado ou pelos botões, e só valem no fim:
 * fechar no meio não muda nada. Folha por cima da "Criar imagem", então Esc e voltar saem só daqui e o foco volta ao botão.
 */
export function AlinharCorpos({ imagem, fotoIds, marcas, rotacoes, tamanhos, baixar, aoConcluir, aoFechar }: {
  imagem: ImagemDaComparacao;
  /** As fotos a marcar, na ordem. */
  fotoIds: readonly string[];
  marcas: Readonly<Record<string, Marcas>>;
  rotacoes: Readonly<Record<string, Rotacao>>;
  tamanhos: Readonly<Record<string, Tamanho>>;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoConcluir: (marcas: Record<string, Marcas>) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const ladoALado = width >= LARGURA_MENU_LATERAL;
  const instrucoesId = useId();
  const [indice, setIndice] = useState(0);
  const [prontas, setProntas] = useState<Record<string, Marcas>>({});
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [anuncio, setAnuncio] = useState('');
  const [pegando, setPegando] = useState(false);
  const [focoVisivel, setFocoVisivel] = useState(false);

  const id = fotoIds[indice];
  const foto = imagem.fotos.find((f) => f.fotoId === id) ?? imagem.fotos[0];
  const rotacao = rotacoes[id] ?? 0;
  const inicial = (fotoId: string): Passo => {
    const salvas = marcas[fotoId];
    const giro = rotacoes[fotoId] ?? 0;
    if (!salvas) return passoVazio();
    return { pontos: { pescoco: girarPonto(salvas.pescoco, giro), referencia: girarPonto(salvas.referencia, giro) }, feito: { pescoco: true, referencia: true }, ativo: 'pescoco' };
  };
  const [passo, setPasso] = useState<Passo>(() => inicial(id));

  const baixada = useCarregar(`alinhar:${id}`, () => baixar(foto));
  const lida = useEnderecoDoBlob(baixada.dadosDeOutraChave ? undefined : baixada.dados);
  const endereco = lida.emDia ? lida.endereco : undefined;
  const erro = baixada.erro ?? (lida.erro ? new Error('Não foi possível ler a foto.') : undefined);

  const girada = fotoGirada(tamanhos[id], rotacao);
  const escala = area.largura > 0 ? Math.min(area.largura / girada.largura, area.altura / girada.altura) : 0;
  const caixa = { largura: Math.max(1, Math.floor(girada.largura * escala)), altura: Math.max(1, Math.floor(girada.altura * escala)) };
  /** A lupa vai para a sobra ao lado da foto: por cima dela, em tela estreita, cobriria o próprio ponto. */
  const ladoDaLupa = -Math.min((area.largura - caixa.largura) / 2, LUPA + espaco(1));

  const completo = passo.feito.pescoco && passo.feito.referencia;
  const servem = marcasServem(passo.pontos, 0);
  const ultima = indice === fotoIds.length - 1;
  const instrucao = completo ? 'Confira os dois pontos' : passo.ativo === 'pescoco' ? 'Toque na base do pescoço' : textoDaReferencia(imagem.rotulo);
  const data = rotuloDaData(imagem.fotos, foto.data);

  const dizer = (texto: string) => {
    setAnuncio((a) => (a === texto ? `${texto} ` : texto));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  const andar = (x: -1 | 0 | 1, y: -1 | 0 | 1, shift: boolean) => {
    const novo = moverPonto(passo.pontos[passo.ativo], x, y, shift);
    setPasso(trocarPonto(passo, passo.ativo, novo));
    dizer(`${NOME[passo.ativo]}: ${Math.round(novo.x * 100)}% da largura, ${Math.round(novo.y * 100)}% da altura`);
  };
  /** O botão do rodapé e o Enter: confirma o ponto da vez; com os dois marcados, a próxima foto ou o fim. */
  const avancar = () => {
    if (!completo) {
      setPasso(passo.feito[passo.ativo] ? { ...passo, ativo: OUTRO[passo.ativo] } : confirmarPonto(passo, passo.ativo));
      return;
    }
    if (!servem) return;
    const todas = { ...prontas, [id]: { pescoco: desgirarPonto(passo.pontos.pescoco, rotacao), referencia: desgirarPonto(passo.pontos.referencia, rotacao) } };
    if (ultima) {
      aoConcluir(todas);
      return;
    }
    setProntas(todas);
    setIndice(indice + 1);
    setPasso(inicial(fotoIds[indice + 1]));
  };

  // Toque e arraste são um gesto só: encostar já põe o ponto da vez sob o dedo (ou pega o ponto que está ali), com a lupa;
  // soltar confirma. O que foi pego e onde fica em shared values: o gesto é refeito a cada render do arraste.
  const pego = useSharedValue<{ qual: Qual; dx: number; dy: number } | null>(null);
  const presa = (v: number) => Math.min(1, Math.max(0, v));
  const naFoto = (x: number, y: number): Ponto => ({ x: presa(x / caixa.largura), y: presa(y / caixa.altura) });
  const marcar = Gesture.Pan().runOnJS(true).enabled(!!endereco).maxPointers(1).minDistance(0)
    .onBegin((ev) => {
      const distancia = (qual: Qual) => (passo.feito[qual]
        ? Math.hypot(passo.pontos[qual].x * caixa.largura - ev.x, passo.pontos[qual].y * caixa.altura - ev.y) : Infinity);
      const perto = distancia('pescoco') <= distancia('referencia') ? 'pescoco' : 'referencia';
      const pegou = distancia(perto) <= ALCANCE;
      const qual = pegou ? perto : passo.ativo;
      const dx = pegou ? passo.pontos[qual].x * caixa.largura - ev.x : 0;
      const dy = pegou ? passo.pontos[qual].y * caixa.altura - ev.y : 0;
      pego.set({ qual, dx, dy });
      setPegando(true);
      setPasso((p) => trocarPonto(p, qual, naFoto(ev.x + dx, ev.y + dy)));
    })
    .onUpdate((ev) => {
      const alvo = pego.get();
      if (alvo) setPasso((p) => trocarPonto(p, alvo.qual, naFoto(ev.x + alvo.dx, ev.y + alvo.dy)));
    })
    .onFinalize(() => {
      const alvo = pego.get();
      if (!alvo) return;
      pego.set(null);
      setPegando(false);
      setPasso((p) => confirmarPonto(p, alvo.qual));
    });

  // Na captura e sem seguir adiante: o gesture-handler da web traduz Enter e espaço num toque no meio da foto, que levaria o ponto
  // para lá.
  const teclar = (ev: { key: string; shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; preventDefault: () => void; stopPropagation: () => void }) => {
    if (!endereco || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const seta = { ArrowLeft: SETAS[0], ArrowUp: SETAS[1], ArrowDown: SETAS[2], ArrowRight: SETAS[3] }[ev.key];
    if (seta) andar(seta.x, seta.y, !!ev.shiftKey);
    else if (ev.key === 'Enter' || ev.key === ' ') avancar();
    else return;
    ev.preventDefault();
    ev.stopPropagation();
  };
  // O foco do teclado vai para a foto quando ela aparece: é nela que as setas e o Enter valem.
  const alvo = useRef<View>(null);
  const naTela = !!endereco && escala > 0;
  useEffect(() => {
    if (Platform.OS === 'web' && naTela) (alvo.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true });
  }, [naTela, indice]);
  const doTeclado = Platform.OS === 'web' ? {
    tabIndex: 0 as const,
    'aria-roledescription': 'marcar pontos',
    'aria-describedby': instrucoesId,
    onKeyDownCapture: teclar,
    onFocus: (ev: { target?: unknown }) => setFocoVisivel(!!(ev.target as HTMLElement | undefined)?.matches?.(':focus-visible')),
    onBlur: () => setFocoVisivel(false),
  } : {};

  const vivo = passo.pontos[passo.ativo];
  const texto = (
    <View style={estilos.texto}>
      <Texto variante="pequeno">{fotoIds.length > 1 ? `Foto ${indice + 1} de ${fotoIds.length} · ${data}` : `Foto de ${data}`}</Texto>
      <Texto variante="bloco" nivel={3} role="status">{instrucao}</Texto>
    </View>
  );
  const ajustes = (
    <View style={estilos.ajustes}>
      <Escolha descricao="Ponto a mover" distribuida="larguraToda" segmentosIguais valor={passo.ativo} aoMudar={(ativo) => setPasso({ ...passo, ativo })}
        opcoes={(['pescoco', 'referencia'] as const).map((q) => ({ valor: q, rotulo: `${NUMERO[q]}. ${NOME[q]}` }))} />
      <View style={estilos.linha}>
        {SETAS.map(({ Icone, nome, x, y }) => (
          <IconeBotao key={nome} Icone={Icone} rotulo={`Mover o ponto ${nome}`} moldura desabilitado={!endereco} motivo="A foto ainda está carregando." aoTocar={() => andar(x, y, false)} />
        ))}
        <View style={estilos.empurra} />
        <Botao rotulo="Refazer" rotuloAcessivel="Refazer os pontos desta foto" tipo="fantasma" tamanho="pequeno" Icone={Undo2} aoTocar={() => { setPasso(passoVazio()); dizer('Pontos apagados'); }} />
      </View>
    </View>
  );
  return (
    <Folha visivel titulo="Alinhar corpos" aoFechar={aoFechar} largura={LARGURA_DA_CRIAR_IMAGEM} telaCheiaNoCelular corpoQuePreenche
      rodape={(
        <Botao rotulo={!completo ? 'Confirmar ponto' : ultima ? 'Alinhar corpos' : 'Próxima foto'} desabilitado={!endereco || (completo && !servem)}
          motivo={endereco ? FORA_DE_ORDEM : undefined} aoTocar={avancar} />
      )}>
      <View style={ladoALado ? [estilos.ladoALado, { height: Math.max(ALTURA_MINIMA, Math.min(Math.round(height * 0.9) - FORA_DO_CORPO, ALTURA_MAXIMA)) }] : estilos.empilhado}>
        {ladoALado ? null : texto}
        <View style={[estilos.mesa, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
          <View style={estilos.area} onLayout={({ nativeEvent: { layout } }) => setArea({ largura: Math.floor(layout.width), altura: Math.floor(layout.height) })}>
            {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={baixada.recarregar} /> : escala > 0 ? (
              <GestureDetector gesture={marcar}>
                <View ref={alvo} role="application" accessible={Platform.OS !== 'web'}
                  accessibilityLabel={`Foto de ${data}. ${instrucao}`} accessibilityState={{ busy: !endereco }}
                  accessibilityHint={Platform.OS === 'web' ? undefined : 'Toque no lugar pedido ou use os botões de mover o ponto.'}
                  {...(doTeclado as object)}
                  style={[{ width: caixa.largura, height: caixa.altura, backgroundColor: cores.superficie3 }, Platform.OS === 'web' && estilos.semToqueDoNavegador, focoVisivel && { ...estilos.anel, outlineColor: cores.acao }]}>
                  {endereco ? (
                    <>
                      <FotoInteira endereco={endereco} rotacao={rotacao} largura={caixa.largura} altura={caixa.altura} />
                      {(['pescoco', 'referencia'] as const).filter((q) => passo.feito[q] || q === passo.ativo).map((q) => (
                        <Marcador key={q} qual={q} ponto={passo.pontos[q]} caixa={caixa} ativo={q === passo.ativo} pendente={!passo.feito[q]} />
                      ))}
                      {pegando ? (
                        // Do lado oposto ao dedo, para a mão não a cobrir.
                        <View pointerEvents="none" aria-hidden testID="lupa" style={[estilos.lupa, vivo.x < 0.5 ? { right: ladoDaLupa } : { left: ladoDaLupa }]}>
                          <View style={{ position: 'absolute', left: LUPA / 2 - vivo.x * caixa.largura * AUMENTO, top: LUPA / 2 - vivo.y * caixa.altura * AUMENTO, width: caixa.largura * AUMENTO, height: caixa.altura * AUMENTO }}>
                            <FotoInteira endereco={endereco} rotacao={rotacao} largura={caixa.largura * AUMENTO} altura={caixa.altura * AUMENTO} />
                          </View>
                          <View style={[estilos.mira, estilos.miraHorizontal]} />
                          <View style={[estilos.mira, estilos.miraVertical]} />
                        </View>
                      ) : null}
                    </>
                  ) : <View style={estilos.area}><Texto variante="pequeno">Carregando a foto…</Texto></View>}
                </View>
              </GestureDetector>
            ) : null}
          </View>
        </View>
        {ladoALado ? (
          <View style={estilos.painel}>
            {texto}
            {ajustes}
            {Platform.OS === 'web' ? <Texto variante="pequeno">{INSTRUCOES}</Texto> : null}
          </View>
        ) : ajustes}
        {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES}</Texto></View> : null}
        <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
      </View>
    </Folha>
  );
}

/** A mesma largura da folha de trás: uma cobre a outra. */
export const LARGURA_DA_CRIAR_IMAGEM = 1200;

/** A foto inteira, já girada, num retângulo com a proporção dela girada. */
function FotoInteira({ endereco, rotacao, largura, altura }: { endereco: string; rotacao: Rotacao; largura: number; altura: number }) {
  const deitada = rotacao === 90 || rotacao === 270;
  const [l, a] = deitada ? [altura, largura] : [largura, altura];
  return (
    <View pointerEvents="none" aria-hidden style={{ position: 'absolute', left: (largura - l) / 2, top: (altura - a) / 2, width: l, height: a, transform: [{ rotate: `${rotacao}deg` }] }}>
      <Image source={{ uri: endereco }} cachePolicy="none" contentFit="fill" style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Anel branco com contorno escuro (aparece sobre qualquer foto) e o número do ponto; o que ainda falta marcar é tracejado. */
function Marcador({ qual, ponto, caixa, ativo, pendente }: { qual: Qual; ponto: Ponto; caixa: Tamanho; ativo: boolean; pendente: boolean }) {
  return (
    <View pointerEvents="none" aria-hidden testID={`ponto-${qual}`} style={[estilos.marcador, { left: ponto.x * caixa.largura - MARCADOR / 2, top: ponto.y * caixa.altura - MARCADOR / 2 }]}>
      <View style={[estilos.anelEscuro, ativo && estilos.anelAtivo]}>
        <View style={[estilos.anelClaro, pendente && estilos.tracejado]} />
      </View>
      <View style={estilos.centro} />
      <View style={estilos.etiqueta}><Texto style={estilos.numero}>{NUMERO[qual]}</Texto></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  ladoALado: { flexDirection: 'row', gap: espaco(3) },
  empilhado: { flex: 1, gap: espaco(1.5) },
  mesa: { flex: 1, borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden', padding: espaco(1) },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  painel: { width: LARGURA_DO_PAINEL, gap: espaco(2) },
  texto: { gap: espaco(0.5) },
  ajustes: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  empurra: { flex: 1 },
  semToqueDoNavegador: { touchAction: 'none', cursor: 'crosshair', userSelect: 'none' } as unknown as ViewStyle,
  anel: { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 } as unknown as ViewStyle,
  marcador: { position: 'absolute', width: MARCADOR, height: MARCADOR, alignItems: 'center', justifyContent: 'center' },
  anelEscuro: { ...StyleSheet.absoluteFill, borderRadius: MARCADOR / 2, borderWidth: 1, borderColor: CAMADA_DA_FOTO.fundo },
  anelAtivo: { backgroundColor: CAMADA_DA_FOTO.sobre, borderWidth: 2 },
  anelClaro: { flex: 1, borderRadius: MARCADOR / 2, borderWidth: 2, borderColor: CAMADA_DA_FOTO.icone },
  tracejado: { borderStyle: 'dashed' },
  centro: { width: 6, height: 6, borderRadius: 3, backgroundColor: CAMADA_DA_FOTO.icone, borderWidth: 1, borderColor: CAMADA_DA_FOTO.fundo },
  etiqueta: { position: 'absolute', left: MARCADOR + 2, top: 4, minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: CAMADA_DA_FOTO.fundo },
  numero: { color: CAMADA_DA_FOTO.icone, fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
  lupa: { position: 'absolute', top: 0, width: LUPA, height: LUPA, borderRadius: LUPA / 2, overflow: 'hidden', borderWidth: 2, borderColor: CAMADA_DA_FOTO.icone, backgroundColor: CAMADA_DA_FOTO.fundo },
  mira: { position: 'absolute', backgroundColor: CAMADA_DA_FOTO.icone },
  miraHorizontal: { left: LUPA / 2 - 14, width: 24, top: LUPA / 2 - 3, height: 2 },
  miraVertical: { top: LUPA / 2 - 14, height: 24, left: LUPA / 2 - 3, width: 2 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
