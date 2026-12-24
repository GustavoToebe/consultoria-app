import { Check } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { FotoDaLinha } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { coresDaEdicao } from '../../ui/selecao';
import { Texto } from '../../ui/Texto';

const MINIATURA = 48;
const PROPORCAO_DA_FOTO = 3 / 4;

/**
 * Qual foto os controles ajustam: miniatura com a data, a escolhida com a moldura de "em edição" (cor de ação e ✓), como a
 * borda dela na prévia. Grupo de rádio (APG): Tab entra na escolhida, as setas trocam.
 */
export function MiniaturasDaFoto({ opcoes, escolhida, baixar, aoEscolher }: {
  opcoes: { foto: FotoDaLinha; rotulo: string }[];
  escolhida: string;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoEscolher: (fotoId: string) => void;
}) {
  const { cores } = useTema();
  const edicao = coresDaEdicao(cores);
  const nos = useRef<Record<string, HTMLElement | null>>({});
  const teclar = (indice: number) => (ev: { key: string; preventDefault: () => void }) => {
    const passo = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0;
    if (!passo) return;
    ev.preventDefault();
    const proxima = opcoes[(indice + passo + opcoes.length) % opcoes.length].foto.fotoId;
    aoEscolher(proxima);
    nos.current[proxima]?.focus?.();
  };
  return (
    <View role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel="Foto a ajustar" style={estilos.miniaturas}>
      {opcoes.map(({ foto, rotulo }, indice) => {
        const marcada = foto.fotoId === escolhida;
        return (
          <Pressable
            key={foto.fotoId}
            ref={(no) => { nos.current[foto.fotoId] = no as unknown as HTMLElement | null; }}
            role="radio"
            accessibilityRole="radio"
            accessibilityLabel={rotulo}
            accessibilityState={{ checked: marcada }}
            aria-checked={marcada}
            onPress={() => aoEscolher(foto.fotoId)}
            {...(Platform.OS === 'web' ? { tabIndex: marcada ? 0 : -1, onKeyDown: teclar(indice) } : {})}
            style={[estilos.miniatura, marcada
              ? { borderColor: edicao.borda, backgroundColor: edicao.fundo, boxShadow: edicao.halo }
              : { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
            <View aria-hidden importantForAccessibility="no-hide-descendants">
              <ImagemProtegida chave={`miniatura:${foto.fotoId}`} carregar={() => baixar(foto)} descricao={rotulo}
                tamanho={MINIATURA} altura={Math.round(MINIATURA / PROPORCAO_DA_FOTO)} dentroDeBotao />
            </View>
            <View style={estilos.legenda}>
              {marcada ? <Check size={14} color={cores.acao} strokeWidth={2.5} /> : null}
              <Texto variante="pequeno" cor={marcada ? cores.texto : undefined} numberOfLines={1}>{rotulo}</Texto>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  miniaturas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  miniatura: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(0.5), gap: espaco(0.5), alignItems: 'center', minWidth: 64 },
  legenda: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
