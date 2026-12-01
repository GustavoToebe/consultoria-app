import { Image } from 'expo-image';
import { Camera, Film, ImagePlus, X } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';

import { textoDaMidia, vagasDaMidia, type MidiaEscolhida } from '../../dominio/salvarTreino';
import { textoDaDuracaoAoVivo } from '../../dominio/treinoAoVivo';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import type { OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';

const MINIATURA = 96;

/** Quem vê: o cartão de compartilhar (F4) só usa a foto se o aluno escolher um modelo com foto. */
export const TEXTO_DA_MIDIA =
  'Até 4 fotos e 1 vídeo de até 30 segundos. Só você e seu treinador veem. A foto só vai ao cartão de compartilhar se você escolher um modelo com foto.';

export const TEXTO_SOBE_DEPOIS = 'As fotos e o vídeo sobem quando houver conexão.';

interface Props {
  midias: MidiaEscolhida[];
  online: boolean;
  /** Um seletor aberto ou foto sendo reduzida: os botões mostram o andamento e não abrem outro. */
  ocupado: boolean;
  erro: string | null;
  aoAdicionarFotos: (origem: OrigemDaFoto) => void;
  aoAdicionarVideo: () => void;
  aoRemover: (id: string) => void;
}

/**
 * "Adicionar foto ou vídeo" do Salvar treino: miniaturas com o X de remover e os botões de escolher. Até 4 fotos e 1 vídeo
 * (D6); a câmera só para foto e só no celular (vídeo gravado pede o microfone). A mídia nunca segura o Salvar: sem
 * conexão entra na fila e sobe depois.
 */
export function MidiaDoTreino({ midias, online, ocupado, erro, aoAdicionarFotos, aoAdicionarVideo, aoRemover }: Props) {
  const { cores } = useTema();
  const vagas = vagasDaMidia(midias);
  const semFoto = vagas.fotos === 0 ? 'Este treino já tem 4 fotos.' : undefined;
  const semVideo = vagas.video ? undefined : 'Este treino já tem um vídeo.';
  return (
    <View style={estilos.bloco}>
      <Texto variante="pequeno">{TEXTO_DA_MIDIA}</Texto>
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
                  <IconeBotao Icone={X} rotulo={`Remover ${nome.toLowerCase()}`} moldura compacto aoTocar={() => aoRemover(m.id)} />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {midias.length ? <Texto variante="pequeno" numerico>{textoDaMidia(midias)}</Texto> : null}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {!online && midias.length ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{TEXTO_SOBE_DEPOIS}</Texto> : null}
      <LinhaDeAcoes>
        <Botao rotulo="Escolher fotos" tipo="secundario" Icone={ImagePlus} carregando={ocupado} desabilitado={!!semFoto} motivo={semFoto}
          aoTocar={() => aoAdicionarFotos('galeria')} />
        {Platform.OS === 'web' ? null : (
          <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} carregando={ocupado} desabilitado={!!semFoto} motivo={semFoto}
            aoTocar={() => aoAdicionarFotos('camera')} />
        )}
        <Botao rotulo="Escolher vídeo" tipo="secundario" Icone={Film} carregando={ocupado} desabilitado={!!semVideo} motivo={semVideo}
          aoTocar={aoAdicionarVideo} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  celula: { position: 'relative' },
  miniatura: { width: MINIATURA, height: MINIATURA, borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  video: { alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  // O alvo de 44 do X fica sobre o canto da miniatura (o desenho de 32 dentro dele).
  remover: { position: 'absolute', top: -espaco(0.5), right: -espaco(0.5) },
});
