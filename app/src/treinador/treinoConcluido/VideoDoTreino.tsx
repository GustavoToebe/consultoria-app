import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ExternalLink, Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { MidiaDaSessao } from '../../api/tipos';
import { duracaoDoVideo } from '../../dominio/treinoConcluidoNaFicha';
import { useTema } from '../../tema/TemaProvider';
import { espaco, ESCURO, RAIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useEnderecoDoBlob } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** O vídeo tem até 30 s, em pé ou deitado: a caixa é 16:9 com o vídeo inteiro (`contain`) sobre o fundo escuro da foto. */
const PROPORCAO = 16 / 9;
export type FonteDoVideo = { url: string } | Blob;
const NAO_TOCOU = 'Não foi possível tocar o vídeo.';

/**
 * Vídeo do treino (D6): nada é buscado antes do toque em "Assistir vídeo"; aí a API devolve um endereço de leitura curto do
 * bucket (`link`), que o player toca direto, sem o token nem o cookie da API. Cada abertura pede um endereço novo (o
 * anterior vence). "Abrir em outra aba" (só na web, onde o player do navegador pode recusar) e o erro com "Tentar de novo".
 * O vídeo próprio do exercício usa a mesma peça com `emRepeticao`, e pode vir da cópia do aparelho (`Blob`).
 */
export function VideoDoTreino({ midia, buscarLink, jaAberto, altura, emRepeticao = false }: {
  midia: Pick<MidiaDaSessao, 'id' | 'duracaoSegundos'>; buscarLink: () => Promise<FonteDoVideo>;
  /** Toca mudo e em repetição assim que abre (a demonstração do exercício não tem som), sem "Abrir em outra aba". */
  emRepeticao?: boolean;
  /** Quem abriu já tocou no vídeo (a miniatura da lista): sem o segundo "Assistir vídeo". */
  jaAberto?: boolean;
  /** Altura fixa da caixa no lugar do 16:9: o vídeo em pé fica grande (a fila "Para validar"). */
  altura?: number;
}) {
  const { cores } = useTema();
  const [vez, setVez] = useState(jaAberto ? 1 : 0);
  const duracao = duracaoDoVideo(midia.duracaoSegundos);
  const titulo = duracao ? `Vídeo · ${duracao}` : 'Vídeo';
  const caixa = altura ? { height: altura, aspectRatio: undefined } : null;
  if (vez === 0) {
    return (
      <View style={[estilos.caixa, caixa, estilos.centro, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto variante="bloco" numerico>{titulo}</Texto>
        <Botao rotulo="Assistir vídeo" tipo="secundario" Icone={Play} style={estilos.noCentro} aoTocar={() => setVez(1)} />
      </View>
    );
  }
  return <VideoCarregado key={vez} chave={`video:${midia.id}:${vez}`} titulo={titulo} caixa={caixa} emRepeticao={emRepeticao} buscarLink={buscarLink} aoRepetir={() => setVez((v) => v + 1)} />;
}

type Caixa = { height: number; aspectRatio: undefined } | null;
interface DoPlayer { titulo: string; caixa: Caixa; emRepeticao: boolean; aoRepetir: () => void }

function VideoCarregado({ chave, buscarLink, ...resto }: DoPlayer & { chave: string; buscarLink: () => Promise<FonteDoVideo> }) {
  const { caixa, aoRepetir } = resto;
  const { cores } = useTema();
  const link = useCarregar(chave, buscarLink);
  const copia = link.dados instanceof Blob ? link.dados : undefined;
  const { endereco, erro: copiaIlegivel } = useEnderecoDoBlob(copia);
  if (link.erro) return <MensagemErro texto={textoDoErro(link.erro)} erro={link.erro} tentarDeNovo={aoRepetir} />;
  if (copiaIlegivel) return <MensagemErro texto={NAO_TOCOU} tentarDeNovo={aoRepetir} />;
  const url = link.dados instanceof Blob ? endereco : link.dados?.url;
  if (!url) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel="Carregando o vídeo"
        style={[estilos.caixa, caixa, estilos.centro, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <Texto variante="suave">Carregando o vídeo…</Texto>
      </View>
    );
  }
  return <Player url={url} {...resto} />;
}

function Player({ url, titulo, caixa, emRepeticao, aoRepetir }: DoPlayer & { url: string }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const player = useVideoPlayer(url, (p) => {
    p.loop = emRepeticao;
    p.muted = emRepeticao;
  });
  // Depois de montar: na web o `play` só alcança o `<video>` que já está na página.
  useEffect(() => { if (emRepeticao) player.play(); }, [player, emRepeticao]);
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const abrir = async () => {
    if (!(await abrirLinkExterno(url))) avisar('Não foi possível abrir o vídeo. Tente de novo.', 'perigo');
  };
  const botaoAbrir = Platform.OS !== 'web' || emRepeticao ? null : <Botao rotulo="Abrir em outra aba" tipo="fantasma" Icone={ExternalLink} aoTocar={() => void abrir()} />;
  if (status === 'error') {
    return (
      <View style={estilos.coluna}>
        <MensagemErro texto={NAO_TOCOU} tentarDeNovo={aoRepetir} />
        {botaoAbrir}
      </View>
    );
  }
  return (
    <View style={estilos.coluna}>
      <View style={[estilos.caixa, caixa, { backgroundColor: ESCURO.fundo, borderColor: cores.divisor }]}>
        <VideoView player={player} nativeControls playsInline contentFit="contain" style={estilos.video} accessibilityLabel={titulo} />
        {status === 'loading' ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.centro]} accessibilityRole="progressbar" accessibilityLabel="Carregando o vídeo">
            <Texto cor={ESCURO.texto}>Carregando o vídeo…</Texto>
          </View>
        ) : null}
      </View>
      {botaoAbrir}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(1), alignItems: 'flex-start' },
  caixa: { width: '100%', aspectRatio: PROPORCAO, borderRadius: RAIO, borderWidth: 1, overflow: 'hidden' },
  centro: { alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(2) },
  noCentro: { alignSelf: 'center' },
  video: { width: '100%', height: '100%' },
});
