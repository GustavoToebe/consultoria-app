import { useId, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  ajustePadrao, ehPadrao, girarAjuste, textoDoZoom, zoomEm, zoomPorPasso, ZOOM_MAXIMO, type Enquadramento, type Sentido, type Tamanho,
} from '../dominio/enquadramento';
import { geometriaDoAvatar, limitarNoAvatar } from '../dominio/fotoDePerfil';
import { ControlesDoEnquadramento } from '../fotos/ControlesDoEnquadramento';
import { GuiasDoEnquadramento, QuadroAjustavel, useGuiasDoGesto } from '../fotos/QuadroAjustavel';
import { useTema } from '../tema/TemaProvider';
import { ESCURO, espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';

/** O que a folha gasta além do quadrado: cabeçalho, rodapé, respiros, dica e controles (a mesma conta do "Ajustar foto"). */
const FOLGA_DA_FOLHA = 330;
const LADO_MINIMO = 200;
/** Maior que a foto de perfil (512) não mostra nada a mais. */
const LADO_MAXIMO = 512;
const INSTRUCOES = 'Setas movem, mais e menos aproximam, colchetes giram, zero restaura.';

export interface FotoDePerfilEmAjuste {
  /** Muda a cada foto escolhida: a folha começa do enquadramento original. */
  chave: string;
  /** `file:` (celular) ou `blob:`/`data:` (web) da foto já reduzida e sem EXIF. */
  uri: string;
}

interface Props {
  emAjuste: FotoDePerfilEmAjuste | null;
  aoUsar: (tamanho: Tamanho | null, ajuste: Enquadramento) => void;
  aoFechar: () => void;
}

/**
 * "Ajustar foto de perfil" (modal da foto de 11/12): a foto nova no formato do avatar antes de salvar. As mesmas peças do
 * "Ajustar foto" do envio do aluno (`QuadroAjustavel`, `ControlesDoEnquadramento`: arrastar, pinça ou roda, zoom − +,
 * girar ↺ ↻, restaurar), com o quadro quadrado e a máscara redonda do avatar: o que aparece no círculo é o que vai ficar.
 * A foto sempre cobre o quadrado (`limitarNoAvatar`). "Usar foto" recorta no aparelho (`recortarFotoDePerfil`).
 */
export function FolhaAjustarFotoDePerfil(props: Props) {
  if (!props.emAjuste) return null;
  return <Conteudo key={props.emAjuste.chave} {...props} foto={props.emAjuste} />;
}

function Conteudo({ foto, aoUsar, aoFechar }: Props & { foto: FotoDePerfilEmAjuste }) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const instrucoesId = useId();
  const guias = useGuiasDoGesto();
  const [ajuste, setAjuste] = useState<Enquadramento>(ajustePadrao());
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [largura, setLargura] = useState(0);
  const [anuncio, setAnuncio] = useState('');

  const efetivo = tamanho ? limitarNoAvatar(ajuste, tamanho) : ajustePadrao();
  const g = tamanho ? geometriaDoAvatar(tamanho) : null;
  const alturaMaxima = Math.max(LADO_MINIMO, width >= LARGURA_MENU_LATERAL ? Math.round(height * 0.9) - FOLGA_DA_FOLHA : Math.round(height * 0.5));
  const lado = largura > 2 ? Math.max(1, Math.floor(Math.min(largura - 2, alturaMaxima, LADO_MAXIMO))) : 0;
  const motivo = falhou ? 'A foto não carregou.' : !tamanho ? 'A foto ainda está carregando.' : undefined;

  const mudar = (novo: Enquadramento, texto?: string) => {
    setAjuste(tamanho ? limitarNoAvatar(novo, tamanho) : novo);
    if (!ehPadrao(novo)) guias.pulsar();
    if (texto) {
      setAnuncio((a) => (a === texto ? `${texto} ` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
  const girar = (sentido: Sentido) => {
    if (g) mudar(girarAjuste(efetivo, g, sentido), 'Foto girada');
  };

  const dica = Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL
    ? 'Arraste para enquadrar; a roda do mouse aproxima.'
    : 'Arraste para enquadrar e faça pinça para aproximar, ou use os botões.';

  return (
    <Folha visivel titulo="Ajustar foto de perfil" aoFechar={aoFechar}
      rodape={<Botao rotulo="Usar foto" desabilitado={!tamanho && !falhou} motivo={motivo} aoTocar={() => aoUsar(tamanho, efetivo)} />}>
      <View style={estilos.corpo}>
        <View style={estilos.palco} onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))}>
          {lado > 0 ? (
            // O círculo do avatar: o recorte é o quadrado, e o avatar mostra o quadrado inteiro dentro do círculo.
            <View style={[estilos.moldura, { width: lado + 2, height: lado + 2, borderRadius: (lado + 2) / 2, backgroundColor: ESCURO.fundo, borderColor: cores.divisor }]}>
              <QuadroAjustavel
                chave={foto.chave}
                endereco={foto.uri}
                descricao="Foto de perfil nova"
                rotuloDaData="foto de perfil"
                nome="Enquadrar a foto de perfil"
                estilo={{ left: 0, top: 0, width: lado, height: lado }}
                quadro={g?.quadro ?? { largura: 1, altura: 1 }}
                outrosQuadros={[]}
                ajuste={efetivo}
                escolhida
                marcarEscolhida={false}
                instrucoesId={instrucoesId}
                arrastoLivre
                aoAjustar={mudar}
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
          aoPasso={(d) => { if (g && tamanho) { const novo = limitarNoAvatar(zoomPorPasso(efetivo, g, d), tamanho); mudar(novo, `Zoom ${textoDoZoom(novo.zoom)}`); } }}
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
