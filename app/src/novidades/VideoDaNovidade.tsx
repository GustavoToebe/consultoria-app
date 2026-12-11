import { ExternalLink, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PlayerDeVideo } from '../comunidade/PlayerDeVideo';
import { idDoYoutube, urlNoYoutube } from '../dominio/comunidade';
import { linkParaAbrir } from '../dominio/links';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { Botao } from '../ui/Botao';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import type { Capitulo } from './leitura';
import { linkNoTempo } from './regras';

/**
 * Vídeo da novidade com capítulos. YouTube: o player sem cookie (`youtube-nocookie`, o da Comunidade) só monta depois do
 * toque, e cada capítulo monta de novo começando naquele segundo; "Abrir no YouTube" fica embaixo. Outro link (Vimeo,
 * arquivo): a regra do projeto manda abrir fora do app, então "Abrir vídeo" e os capítulos abrem o link no tempo (`#t=`).
 */
/** `esticar`: ocupa a altura da coluna e leva o "Abrir no YouTube" para a base (lado a lado com o texto, as duas colunas terminam juntas). */
export function VideoDaNovidade({ url, capitulos, titulo, esticar }: { url: string; capitulos: readonly Capitulo[]; titulo: string; esticar?: boolean }) {
  const { cores } = useTema();
  const id = idDoYoutube(url);
  const externo = id ? urlNoYoutube(id) : linkParaAbrir(url);
  // `null` = ainda não tocou (nenhum player montado); senão o segundo em que o player começa.
  const [inicio, setInicio] = useState<number | null>(null);
  if (!externo) return null;
  const tocar = (segundos: number) => (id ? setInicio(segundos) : void abrirLinkExterno(linkNoTempo(externo, segundos)));
  return (
    <View style={[estilos.bloco, esticar ? estilos.esticado : null]}>
      {id ? (
        <View style={[estilos.quadro, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
          {inicio !== null ? <PlayerDeVideo key={inicio} id={id} titulo={titulo} inicio={inicio} /> : (
            <Pressable accessibilityRole="button" accessibilityLabel={`Assistir aqui: ${titulo}`} onPress={() => tocar(0)} style={estilos.alvo}>
              {(estado) => (
                <View style={[estilos.pilula, { backgroundColor: sobre(estado) ? cores.superficie2 : cores.superficie, borderColor: cores.bordaCampo }]}>
                  <Play size={18} color={cores.texto} fill={cores.texto} aria-hidden />
                  <Texto style={{ fontFamily: fontes.semi }}>Assistir aqui</Texto>
                </View>
              )}
            </Pressable>
          )}
        </View>
      ) : null}
      {capitulos.length ? (
        <View role="list" aria-label={`Capítulos de ${titulo}`} style={estilos.capitulos}>
          {capitulos.map((c) => (
            <View role="listitem" key={c.segundos}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${c.tempo}, ${c.titulo}${id ? '' : ' (abre fora do app)'}`}
                aria-current={id && inicio === c.segundos ? true : undefined} onPress={() => tocar(c.segundos)}
                style={(estado) => [estilos.capitulo, { backgroundColor: sobre(estado) || (id && inicio === c.segundos) ? cores.superficie3 : 'transparent' }]}>
                <Texto variante="pequeno" numerico style={[estilos.tempo, { color: cores.texto }]}>{c.tempo}</Texto>
                <Texto style={estilos.tituloDoCapitulo}>{c.titulo}</Texto>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <LinhaDeAcoes style={esticar ? estilos.naBase : undefined}>
        <Botao rotulo={id ? 'Abrir no YouTube' : 'Abrir vídeo'} rotuloAcessivel={`${id ? 'Abrir no YouTube' : 'Abrir vídeo'}: ${titulo}`}
          tipo="secundario" Icone={ExternalLink} aoTocar={() => void abrirLinkExterno(externo)} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  esticado: { flexGrow: 1 },
  naBase: { marginTop: 'auto' },
  quadro: { width: '100%', aspectRatio: 16 / 9, borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  alvo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pilula: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), borderRadius: 999, borderWidth: 1 },
  capitulos: { gap: espaco(0.25) },
  capitulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: RAIO },
  tempo: { minWidth: 48, fontFamily: fontes.semi },
  tituloDoCapitulo: { flex: 1, minWidth: 0 },
});
