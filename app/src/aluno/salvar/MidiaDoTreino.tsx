import { Image } from 'expo-image';
import { Camera, Film, ImagePlus, X, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { FOTOS_MAXIMAS_POR_TREINO, VIDEO_SEGUNDOS_MAXIMOS } from '../../dominio/midiaDoTreino';
import { contagemDaMidia, vagasDaMidia, type MidiaEscolhida } from '../../dominio/salvarTreino';
import { textoDaDuracaoAoVivo } from '../../dominio/treinoAoVivo';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro } from '../../ui/Campo';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';

const MINIATURA = 96;

/**
 * Quem vê (rodada 2 do APK, 01/12, item 6: texto curto). Os limites estão no contador; que a foto só vai ao cartão de
 * compartilhar com um modelo "Com foto" é dito na escolha do modelo, no cartão do treino.
 */
export const TEXTO_DA_MIDIA = 'Só você e seu treinador veem.';

export const TEXTO_SOBE_DEPOIS = 'As fotos e o vídeo sobem quando houver conexão.';

interface Props {
  midias: MidiaEscolhida[];
  online: boolean;
  /** Um seletor aberto ou foto sendo reduzida: os blocos mostram o andamento e não abrem outro. */
  ocupado: boolean;
  erro: string | null;
  aoAdicionarFotos: (origem: OrigemDaFoto) => void;
  aoAdicionarVideo: () => void;
  aoRemover: (id: string) => void;
}

/**
 * "Adicionar foto ou vídeo" do Salvar treino (item 6 da rodada 2 do APK, 01/12): Galeria · Câmera · Vídeo em três blocos
 * iguais numa linha (no lugar de três botões que quebravam em duas linhas), as miniaturas com o × de tirar e o contador
 * "2/4 fotos · 0/1 vídeo". Até 4 fotos e 1 vídeo (D6); a câmera só para foto e só no celular (vídeo gravado pede o
 * microfone), então na web são dois blocos. A mídia nunca segura o Salvar: sem conexão entra na fila e sobe depois.
 */
export function MidiaDoTreino({ midias, online, ocupado, erro, aoAdicionarFotos, aoAdicionarVideo, aoRemover }: Props) {
  const { cores } = useTema();
  const vagas = vagasDaMidia(midias);
  const contagem = contagemDaMidia(midias);
  const semFoto = vagas.fotos === 0 ? 'Este treino já tem 4 fotos.' : undefined;
  const semVideo = vagas.video ? undefined : 'Este treino já tem um vídeo.';
  const motivos = [...new Set([semFoto, semVideo].filter((m): m is string => !!m))];
  const video = contagem.video ? 1 : 0;
  return (
    <View style={estilos.bloco}>
      <Texto variante="pequeno">{TEXTO_DA_MIDIA}</Texto>
      <View style={estilos.blocos}>
        <BlocoDeMidia rotulo="Galeria" rotuloAcessivel="Galeria: escolher fotos" Icone={ImagePlus} ocupado={ocupado} motivo={semFoto}
          aoTocar={() => aoAdicionarFotos('galeria')} />
        {Platform.OS === 'web' ? null : (
          <BlocoDeMidia rotulo="Câmera" rotuloAcessivel="Câmera: fotografar agora" Icone={Camera} ocupado={ocupado} motivo={semFoto}
            aoTocar={() => aoAdicionarFotos('camera')} />
        )}
        <BlocoDeMidia rotulo="Vídeo" rotuloAcessivel={`Vídeo: escolher vídeo de até ${VIDEO_SEGUNDOS_MAXIMOS} segundos`} Icone={Film}
          ocupado={ocupado} motivo={semVideo} aoTocar={aoAdicionarVideo} />
      </View>
      {motivos.map((m) => <Texto key={m} variante="pequeno">{m}</Texto>)}
      {midias.length ? (
        <View style={estilos.grade}>
          {midias.map((m, i) => {
            const nome = m.tipo === 'FOTO' ? `Foto ${midias.slice(0, i + 1).filter((x) => x.tipo === 'FOTO').length}` : 'Vídeo';
            return (
              <View key={m.id} style={estilos.celula}>
                {m.tipo === 'FOTO' ? (
                  <Image source={{ uri: m.uri }} cachePolicy="none" contentFit="cover" accessibilityLabel={nome}
                    style={[estilos.miniatura, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]} />
                ) : (
                  <View accessible accessibilityRole="image" accessibilityLabel={`Vídeo de ${textoDaDuracaoAoVivo(Math.round(m.duracaoSegundos ?? 0))}`}
                    style={[estilos.miniatura, estilos.video, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                    <Film size={24} color={cores.textoSuave} aria-hidden />
                    <Texto variante="pequeno" numerico>{textoDaDuracaoAoVivo(Math.round(m.duracaoSegundos ?? 0))}</Texto>
                  </View>
                )}
                <View style={estilos.remover}>
                  <IconeBotao Icone={X} rotulo={`Tirar ${nome.toLowerCase()}`} moldura compacto aoTocar={() => aoRemover(m.id)} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      <Texto variante="pequeno" numerico
        accessibilityLabel={`${contagem.fotos} de ${FOTOS_MAXIMAS_POR_TREINO} fotos, ${video} de 1 vídeo de até ${VIDEO_SEGUNDOS_MAXIMOS} segundos`}>
        {`${contagem.fotos}/${FOTOS_MAXIMAS_POR_TREINO} fotos · ${video}/1 vídeo de até ${VIDEO_SEGUNDOS_MAXIMOS} s`}
      </Texto>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {!online && midias.length ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{TEXTO_SOBE_DEPOIS}</Texto> : null}
    </View>
  );
}

interface PropsDoBloco {
  rotulo: string;
  rotuloAcessivel: string;
  Icone: LucideIcon;
  ocupado: boolean;
  /** Por que não dá para escolher mais (limite atingido): bloco cinza, motivo embaixo da linha e na dica. */
  motivo?: string;
  aoTocar: () => void;
}

/**
 * Um dos blocos (peça local: o `Botao` põe ícone e rótulo lado a lado e não divide a linha em partes iguais). Visual do
 * `Botao secundario` (poço `superficie2`, contorno `borda`, `bordaCampo` e `sobre` com o mouse ou o dedo em cima) e o
 * cinza único do desabilitado.
 */
function BlocoDeMidia({ rotulo, rotuloAcessivel, Icone, ocupado, motivo, aoTocar }: PropsDoBloco) {
  const { cores } = useTema();
  const desabilitado = !!motivo;
  const cinza = coresDoDesabilitado(cores);
  const texto = desabilitado ? cinza.texto : cores.texto;
  return (
    <Pressable onPress={aoTocar} disabled={desabilitado || ocupado}
      accessibilityRole="button" accessibilityLabel={rotuloAcessivel} accessibilityHint={motivo}
      accessibilityState={{ disabled: desabilitado, busy: ocupado }} aria-disabled={desabilitado || undefined} aria-busy={ocupado || undefined}
      style={(estado) => [estilos.botao, desabilitado
        ? { backgroundColor: cinza.fundo, borderColor: cinza.borda }
        : { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
      {ocupado && !desabilitado ? <ActivityIndicator size="small" color={cores.texto} /> : <Icone size={22} color={texto} aria-hidden />}
      <Texto style={[estilos.rotulo, { color: texto }]}>{rotulo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  blocos: { flexDirection: 'row', gap: espaco(1) },
  botao: {
    flexBasis: 0, flexGrow: 1, minWidth: 0, minHeight: ALVO_TOQUE + espaco(3), paddingVertical: espaco(1.25), paddingHorizontal: espaco(0.5),
    borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', gap: espaco(0.5),
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 18, textAlign: 'center' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginTop: espaco(0.5) },
  celula: { position: 'relative' },
  miniatura: { width: MINIATURA, height: MINIATURA, borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  video: { alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  // O alvo de 44 do X fica sobre o canto da miniatura (o desenho de 32 dentro dele).
  remover: { position: 'absolute', top: -espaco(0.5), right: -espaco(0.5) },
});
