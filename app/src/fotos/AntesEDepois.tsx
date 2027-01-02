import { Image } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { depoisDe, intervaloEmTexto } from '../dominio/paginaDaConsultoria';
import { useTema } from '../tema/TemaProvider';
import { CAMADA_DA_FOTO, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { useEnderecoDoBlob } from '../ui/ImagemProtegida';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

/**
 * Um antes e depois da página da consultoria: a imagem da API são duas metades sem texto; "Antes" e o intervalo vão por cima. O texto
 * alternativo não diz de quem é nem quando. `uri` ausente = carregando.
 */
export function AntesEDepois({ uri, intervaloDias, aoFalhar }: { uri?: string; intervaloDias: number; aoFalhar?: () => void }) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState<string>();
  const quebrou = !!uri && falhou === uri;
  return (
    <View role="img" aria-label={quebrou ? 'Antes e depois: a imagem não carregou' : `Antes e depois, ${intervaloEmTexto(intervaloDias)} entre as fotos`}
      style={[estilos.quadro, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      {quebrou ? (
        <View style={estilos.centro}>
          <ImageOff size={28} color={cores.textoSuave} strokeWidth={1.75} aria-hidden />
          <Texto variante="pequeno">A imagem não carregou.</Texto>
        </View>
      ) : uri ? (
        <View style={StyleSheet.absoluteFill} aria-hidden>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="none" loading="lazy"
            onError={() => { setFalhou(uri); aoFalhar?.(); }} />
          <View style={[estilos.metade, { left: 0 }]}><Etiqueta texto="Antes" /></View>
          <View style={[estilos.metade, { right: 0 }]}><Etiqueta texto={depoisDe(intervaloDias)} /></View>
        </View>
      ) : null}
    </View>
  );
}

function Etiqueta({ texto }: { texto: string }) {
  return (
    <View style={estilos.etiqueta}>
      <Texto style={estilos.texto}>{texto}</Texto>
    </View>
  );
}

/** O mesmo, com a imagem baixada pela API com o token (aluno e equipe). */
export function AntesEDepoisProtegido({ chave, baixar, intervaloDias }: { chave: string; baixar: () => Promise<Blob>; intervaloDias: number }) {
  const imagem = useCarregar(chave, baixar);
  const lida = useEnderecoDoBlob(imagem.dados);
  if (imagem.erro || lida.erro) {
    return (
      <View style={estilos.erro}>
        <Texto variante="suave">A imagem não carregou.</Texto>
        <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" aoTocar={imagem.recarregar} />
      </View>
    );
  }
  return <AntesEDepois uri={lida.endereco} intervaloDias={intervaloDias} />;
}

const estilos = StyleSheet.create({
  // A proporção do arquivo (1080 x 720).
  quadro: { width: '100%', aspectRatio: 3 / 2, borderRadius: RAIO, borderWidth: 1, overflow: 'hidden' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco(0.5), padding: espaco(1) },
  metade: { position: 'absolute', bottom: 0, width: '50%', alignItems: 'flex-start', padding: espaco(1) },
  etiqueta: { maxWidth: '100%', borderRadius: RAIO_CONTROLE, backgroundColor: CAMADA_DA_FOTO.fundo, paddingHorizontal: espaco(1), paddingVertical: espaco(0.25) },
  texto: { color: CAMADA_DA_FOTO.icone, fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  erro: { gap: espaco(1), alignItems: 'flex-start' },
});
