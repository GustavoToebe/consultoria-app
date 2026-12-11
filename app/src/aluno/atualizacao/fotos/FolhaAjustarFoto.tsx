import { useId, useState } from 'react';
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
import { ControlesDoEnquadramento } from '../../../fotos/ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto } from '../../../fotos/QuadroAjustavel';
import { useTema } from '../../../tema/TemaProvider';
import { ESCURO, espaco, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Folha } from '../../../ui/Folha';
import { Texto } from '../../../ui/Texto';
import type { FotoEmAjuste } from './ControleDeFotos';

/** Proporção do quadro antes de a foto dizer o tamanho dela (retrato, o comum das fotos de corpo). */
const PROPORCAO_INICIAL = 3 / 4;
/** O que a folha centralizada gasta além da prévia: cabeçalho, rodapé, respiros, dica e controles. */
const FOLGA_DA_FOLHA = 330;
const ALTURA_MINIMA = 200;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';

interface Props {
  emAndamento: FotoEmAjuste | null;
  /** Nome da foto para o leitor ("Frente", ou o rótulo da pergunta). */
  rotulo: string;
  ocupado: boolean;
  aoUsar: (tamanho: Tamanho | null, enquadramento: Enquadramento) => void;
  aoTrocar: () => void;
  aoFechar: () => void;
}

/**
 * "Ajustar foto" (envio da atualização, P1 + P4): a prévia no formato em que a foto vai sair (o da própria foto, girada),
 * arrastar para enquadrar, pinça ou roda para aproximar, e os mesmos controles da comparação (zoom − +, girar ↺ ↻,
 * restaurar), que bastam sem gesto. A grade de terços aparece só enquanto mexe. "Usar foto" aplica o recorte no aparelho
 * (`aplicarAjuste`); "Trocar foto" abre o seletor de novo. Monta de novo a cada foto (`chave`), no enquadramento original.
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
  const guias = useGuiasDoGesto();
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

  const mudar = (novo: Enquadramento, texto?: string) => {
    setAjuste(novo);
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) {
      setAnuncio((a) => (a === texto ? `${texto} ` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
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
        <Botao rotulo="Usar foto" carregando={ocupado} aoTocar={() => aoUsar(tamanho, efetivo)} />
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
            </View>
          ) : null}
        </View>
        <Texto variante="pequeno" style={estilos.centro}>{dica}</Texto>
        {Platform.OS === 'web' ? <View nativeID={instrucoesId} style={estilos.soParaLeitor}><Texto>{INSTRUCOES}</Texto></View> : null}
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
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
