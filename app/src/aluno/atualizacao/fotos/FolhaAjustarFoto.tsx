import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, EyeOff, Minus, Plus, ScanFace, Trash2, Undo2, type LucideIcon } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  ajustePadrao,
  ehPadrao,
  geometriaNoFormato,
  girarNoFormato,
  limitarAjuste,
  textoDoZoom,
  zoomEm,
  zoomPorPasso,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Sentido,
  type Tamanho,
} from '../../../dominio/enquadramento';
import {
  desfazer, escalarTarja, FATOR_DO_TAMANHO, historicoVazio, moverTarjaPorTeclado, MAXIMO_DE_TARJAS, novaTarja, podeDesfazer, registrar, rotuloDaTarja, semTarja, trocarTarja,
  type Tarja, type TipoDeTarja,
} from '../../../dominio/tarjasDaFoto';
import { novoUid } from '../../../dominio/uid';
import { ControlesDoEnquadramento } from '../../../fotos/ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto } from '../../../fotos/QuadroAjustavel';
import { useTema } from '../../../tema/TemaProvider';
import { ESCURO, espaco, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Folha } from '../../../ui/Folha';
import { IconeBotao } from '../../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { Texto } from '../../../ui/Texto';
import { useTeclado } from '../../../ui/usoWeb';
import type { Cobertura } from './aplicarAjuste';
import type { FotoEmAjuste } from './ControleDeFotos';
import { usePintorDeTarjas } from './PintorDeTarjas';
import { TarjasNaPrevia } from './TarjasNaPrevia';

/** Proporção do quadro antes de a foto dizer o tamanho dela (retrato, o comum das fotos de corpo). */
const PROPORCAO_INICIAL = 3 / 4;
/** O que a folha centralizada gasta além da prévia: cabeçalho, rodapé, respiros, dica e controles. */
const FOLGA_DA_FOLHA = 330;
const ALTURA_MINIMA = 200;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';
/** Botões de um toque para a tarja escolhida (a alternativa ao arrasto). */
const PASSOS_DA_TARJA: readonly { Icone: LucideIcon; nome: string; efeito: string; passo: (t: Tarja) => Tarja }[] = [
  { Icone: ArrowLeft, nome: 'Mover a tarja para a esquerda', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, -1, 0, false) },
  { Icone: ArrowUp, nome: 'Mover a tarja para cima', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 0, -1, false) },
  { Icone: ArrowDown, nome: 'Mover a tarja para baixo', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 0, 1, false) },
  { Icone: ArrowRight, nome: 'Mover a tarja para a direita', efeito: 'movida', passo: (t) => moverTarjaPorTeclado(t, 1, 0, false) },
  { Icone: Minus, nome: 'Diminuir a tarja', efeito: 'menor', passo: (t) => escalarTarja(t, 1 / FATOR_DO_TAMANHO) },
  { Icone: Plus, nome: 'Aumentar a tarja', efeito: 'maior', passo: (t) => escalarTarja(t, FATOR_DO_TAMANHO) },
];
const INSTRUCOES_DA_TARJA = 'Setas movem a tarja, com Shift andam mais; mais e menos mudam o tamanho; Delete remove; Ctrl+Z desfaz.';

interface Props {
  emAndamento: FotoEmAjuste | null;
  /** Nome da foto para o leitor ("Frente", ou o rótulo da pergunta). */
  rotulo: string;
  ocupado: boolean;
  /** `cobertura` = as tarjas a pintar (só com a foto carregada); sem tarja, nula. */
  aoUsar: (tamanho: Tamanho | null, enquadramento: Enquadramento, cobertura: Cobertura | null) => void;
  aoTrocar: () => void;
  aoFechar: () => void;
}

/**
 * "Ajustar foto" (envio da atualização, P1 + P4): a prévia no formato em que a foto vai sair (o da própria foto, girada),
 * arrastar para enquadrar, pinça ou roda para aproximar, e os mesmos controles da comparação (zoom − +, girar ↺ ↻,
 * restaurar), que bastam sem gesto. A grade de terços aparece só enquanto mexe. "Cobrir rosto" e "Cobrir partes íntimas"
 * põem uma tarja sólida no lugar sugerido, que se arrasta e redimensiona (várias, remover e desfazer; `dominio/tarjasDaFoto`).
 * "Usar foto" aplica o recorte e pinta as tarjas no aparelho (`aplicarAjuste` + `usePintorDeTarjas`); "Trocar foto" abre
 * o seletor de novo. Monta de novo a cada foto (`chave`), no enquadramento original e sem tarja.
 */
export function FolhaAjustarFoto(props: Props) {
  const { emAndamento } = props;
  if (!emAndamento) return null;
  return <Conteudo key={emAndamento.chave} {...props} foto={emAndamento} />;
}

function Conteudo({ foto, rotulo, ocupado, aoUsar, aoTrocar, aoFechar }: Props & { foto: FotoEmAjuste }) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const instrucoesId = useId();
  const instrucoesDaTarjaId = useId();
  const guias = useGuiasDoGesto();
  const pintor = usePintorDeTarjas();
  const [historico, setHistorico] = useState(historicoVazio);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const tarjas = historico.atual;
  const [ajuste, setAjuste] = useState<Enquadramento>(ajustePadrao());
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [largura, setLargura] = useState(0);
  const [anuncio, setAnuncio] = useState('');

  const g = tamanho ? geometriaNoFormato(tamanho, ajuste.rotacao) : null;
  const efetivo = g ? limitarAjuste(ajuste, g) : ajustePadrao();
  const quadro = g?.quadro ?? { largura: PROPORCAO_INICIAL, altura: 1 };
  const alturaMaxima = Math.max(ALTURA_MINIMA, width >= LARGURA_MENU_LATERAL ? Math.round(height * 0.9) - FOLGA_DA_FOLHA : Math.round(height * 0.5));
  const escala = largura > 2 ? Math.min((largura - 2) / quadro.largura, alturaMaxima / quadro.altura) : 0;
  const caixa = { width: Math.max(1, Math.floor(quadro.largura * escala)), height: Math.max(1, Math.floor(quadro.altura * escala)) };
  const motivo = falhou ? 'A foto não carregou.' : !tamanho ? 'A foto ainda está carregando.' : undefined;
  const motivoDaTarja = motivo ?? (tarjas.length >= MAXIMO_DE_TARJAS ? `Chegou ao limite de ${MAXIMO_DE_TARJAS} tarjas.` : undefined);
  const escolhida = tarjas.find((t) => t.id === selecionada) ?? null;

  const mudar = (novo: Enquadramento, texto?: string) => {
    setAjuste(novo);
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) {
      setAnuncio((a) => (a === texto ? `${texto} ` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
  const avisarTexto = (texto: string) => {
    setAnuncio((a) => (a === texto ? `${texto} ` : texto));
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  const mudarTarjas = (novas: readonly Tarja[], texto?: string) => {
    setHistorico((h) => registrar(h, novas));
    if (texto) avisarTexto(texto);
  };
  const cobrir = (tipo: TipoDeTarja) => {
    if (motivoDaTarja) return;
    const nova = novaTarja(tipo, novoUid(), quadro.largura / quadro.altura);
    mudarTarjas([...tarjas, nova], `${rotuloDaTarja([...tarjas, nova], nova)} adicionada. Arraste para cobrir.`);
    setSelecionada(nova.id);
  };
  // Depois de remover, o foco vai para a próxima tarja (ou a anterior) e, sem nenhuma, para "Cobrir rosto" (web).
  const focoDepoisDeRemover = useRef<string | null>(null);
  useEffect(() => {
    const alvo = focoDepoisDeRemover.current;
    if (!alvo || Platform.OS !== 'web') return;
    focoDepoisDeRemover.current = null;
    const no = alvo === 'cobrir' ? document.querySelector<HTMLElement>('[data-testid="cobrir-rosto"]') : document.getElementById(`tarja-${alvo}`);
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
    if (tamanho) mudar(girarNoFormato(efetivo, tamanho, sentido), 'Foto girada');
  };
  // O quadro gira com a foto (aqui o quadro é a própria foto): o giro do teclado (`[`/`]`) passa pela mesma conta.
  const doQuadro = (novo: Enquadramento, texto?: string) => {
    if (tamanho && novo.rotacao !== efetivo.rotacao && !ehPadrao(novo)) {
      girar((novo.rotacao - efetivo.rotacao + 360) % 360 === 90 ? 'direita' : 'esquerda');
      return;
    }
    mudar(novo, texto);
  };

  const dica = Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL
    ? 'Arraste para enquadrar; a roda do mouse aproxima.'
    : 'Arraste para enquadrar e faça pinça para aproximar, ou use os botões.';

  return (
    <Folha visivel titulo="Ajustar foto" aoFechar={() => { if (!ocupado) aoFechar(); }}
      rodape={<>
        {foto.podeTrocar ? <Botao rotulo="Trocar foto" tipo="secundario" desabilitado={ocupado} motivo="Aguarde a foto ficar pronta." aoTocar={aoTrocar} /> : null}
        <Botao rotulo="Usar foto" carregando={ocupado}
          desabilitado={tarjas.length > 0 && !tamanho} motivo="A foto precisa carregar para a tarja ser aplicada."
          aoTocar={() => aoUsar(tamanho, efetivo, tarjas.length ? { tarjas, pintar: pintor.pintar } : null)} />
      </>}>
      <View style={estilos.corpo} aria-busy={ocupado || undefined}>
        <View style={estilos.palco} onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))}>
          {escala > 0 ? (
            // Fundo escuro fixo (como a prévia do vídeo): a foto nunca deixa faixa, mas carrega em cima dele.
            <View style={[estilos.moldura, { width: caixa.width + 2, height: caixa.height + 2, backgroundColor: ESCURO.fundo, borderColor: cores.divisor }]}>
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
                aoAtivar={guias.aoAtivar}
              />
              {guias.visiveis ? <GuiasDoEnquadramento tipo="tercos" /> : null}
              <TarjasNaPrevia tarjas={tarjas} caixa={caixa} selecionada={selecionada} instrucoesId={instrucoesDaTarjaId}
                aoSelecionar={setSelecionada}
                aoMudar={(t, texto) => mudarTarjas(trocarTarja(tarjas, t), texto)}
                aoRemover={remover} />
            </View>
          ) : null}
        </View>
        <Texto variante="pequeno" style={estilos.centro}>{dica}</Texto>
        {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES}</Texto></View> : null}
        {Platform.OS === 'web' ? <View nativeID={instrucoesDaTarjaId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES_DA_TARJA}</Texto></View> : null}
        <ControlesDoEnquadramento
          zoom={efetivo.zoom}
          minimo={1}
          maximo={ZOOM_MAXIMO}
          padrao={ehPadrao(efetivo)}
          motivo={motivo}
          aoZoom={(z) => { if (g) mudar(zoomEm(efetivo, g, z)); }}
          aoPasso={(d) => { if (g) { const novo = zoomPorPasso(efetivo, g, d); mudar(novo, `Zoom ${textoDoZoom(novo.zoom)}`); } }}
          aoGirar={girar}
          aoRestaurar={() => mudar(ajustePadrao(), 'Enquadramento restaurado')}
          aoMexer={guias.aoAtivar}
        />
        <View style={estilos.cobrir}>
          <LinhaDeAcoes>
            <Botao rotulo="Cobrir rosto" testID="cobrir-rosto" tipo="secundario" Icone={ScanFace} desabilitado={!!motivoDaTarja || ocupado} motivo={motivoDaTarja}
              aoTocar={() => cobrir('rosto')} />
            <Botao rotulo="Cobrir partes íntimas" tipo="secundario" Icone={EyeOff} desabilitado={!!motivoDaTarja || ocupado} motivo={motivoDaTarja}
              aoTocar={() => cobrir('intimas')} />
          </LinhaDeAcoes>
          {escolhida || podeDesfazer(historico) ? (
            // Sem arrastar (WCAG 2.5.7): mover e mudar o tamanho da tarja escolhida com um toque.
            <View style={estilos.linha}>
              {escolhida ? PASSOS_DA_TARJA.map(({ Icone, nome, efeito, passo }) => (
                <IconeBotao key={nome} Icone={Icone} rotulo={nome} moldura desabilitado={ocupado} motivo="Aguarde a foto ficar pronta."
                  aoTocar={() => mudarTarjas(trocarTarja(tarjas, passo(escolhida)), `${rotuloDaTarja(tarjas, escolhida)} ${efeito}`)} />
              )) : null}
              {escolhida ? (
                <Botao rotulo="Remover" rotuloAcessivel={`Remover ${rotuloDaTarja(tarjas, escolhida).toLowerCase()}`} tipo="fantasma" tamanho="pequeno"
                  Icone={Trash2} desabilitado={ocupado} motivo="Aguarde a foto ficar pronta." aoTocar={() => remover(escolhida.id)} />
              ) : null}
              {podeDesfazer(historico) ? (
                <Botao rotulo="Desfazer" rotuloAcessivel="Desfazer a última mudança da tarja" tipo="fantasma" tamanho="pequeno" Icone={Undo2}
                  desabilitado={ocupado} motivo="Aguarde a foto ficar pronta." aoTocar={voltar} />
              ) : null}
            </View>
          ) : null}
          {tarjas.length > 0 && !escolhida ? (
            <Texto variante="pequeno" cor="suave">Toque numa tarja para mover, mudar o tamanho ou remover.</Texto>
          ) : null}
          <Texto variante="pequeno" cor="suave">A tarja é pintada na foto neste aparelho, antes do envio: o que fica embaixo dela não é enviado.</Texto>
        </View>
        {pintor.elemento}
        <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  palco: { alignItems: 'center' },
  moldura: { position: 'relative', overflow: 'hidden', borderWidth: 1 },
  centro: { textAlign: 'center' },
  cobrir: { gap: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
