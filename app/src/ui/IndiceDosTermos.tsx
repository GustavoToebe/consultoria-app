import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';

import { LARGURA_DO_INDICE_DOS_TERMOS } from '../dominio/colunasDosTermos';
import { secaoAtiva, type SecaoDoDocumento } from '../dominio/termos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { useRolagem } from './RolagemComTopo';
import { Texto } from './Texto';
import { sobre } from './sobre';

/** Teclas que rolam a página à mão (fora de campo e de botão, onde Espaço e Enter são do controle). */
const TECLAS_DE_ROLAR = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

/**
 * Seção ativa (web), lida na rolagem da página (o primeiro ancestral rolável do primeiro h3) a cada quadro, pela regra pura
 * `secaoAtiva` (no topo, o primeiro; no meio, o último título que passou de 30% da altura da janela; no fim, o último). O toque no índice marca o
 * item na hora e vale até a próxima rolagem manual (roda do mouse, toque arrastado, tecla de rolar ou a barra de rolagem): a
 * rolagem que o próprio toque provoca não tira a marca. Fora da web, fica no item tocado. `ids` são os ids no DOM dos
 * títulos; lista vazia desliga. Usado também pelo "Nesta página" da Ajuda (`ajuda/useTopicoVisivel`).
 */
export function useSecaoVisivel(ids: readonly string[]) {
  const [atual, setAtual] = useState(0);
  const clicado = useRef<number | null>(null);
  const chave = ids.join('|');
  useEffect(() => {
    clicado.current = null;
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !chave) return undefined;
    const lista = chave.split('|');
    let rolagem = document.getElementById(lista[0])?.parentElement ?? null;
    while (rolagem && !/(auto|scroll)/.test(getComputedStyle(rolagem).overflowY)) rolagem = rolagem.parentElement;
    const el = rolagem;
    if (!el) return undefined;
    let quadro = 0;
    const ler = () => {
      quadro = 0;
      const topos = lista.map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const onde = el.scrollTop <= 0 ? 'topo' : el.scrollTop + el.clientHeight >= el.scrollHeight - 2 ? 'fim' : 'meio';
      setAtual(secaoAtiva(topos, window.innerHeight, onde, clicado.current));
    };
    const aoRolar = () => { if (!quadro) quadro = requestAnimationFrame(ler); };
    const aMao = () => {
      clicado.current = null;
      aoRolar();
    };
    const naBarra = (e: PointerEvent) => { if (e.target === el) aMao(); };
    const naTecla = (e: KeyboardEvent) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (TECLAS_DE_ROLAR.has(e.key) && !alvo?.closest('input, textarea, select, button, a, [role="button"], [role="tab"], [contenteditable="true"]')) aMao();
    };
    el.addEventListener('scroll', aoRolar, { passive: true });
    el.addEventListener('wheel', aMao, { passive: true });
    el.addEventListener('touchmove', aMao, { passive: true });
    el.addEventListener('pointerdown', naBarra);
    window.addEventListener('keydown', naTecla);
    quadro = requestAnimationFrame(ler);
    return () => {
      el.removeEventListener('scroll', aoRolar);
      el.removeEventListener('wheel', aMao);
      el.removeEventListener('touchmove', aMao);
      el.removeEventListener('pointerdown', naBarra);
      window.removeEventListener('keydown', naTecla);
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [chave]);
  const marcar = (i: number) => {
    clicado.current = i;
    setAtual(i);
  };
  return { atual: Math.min(atual, Math.max(0, ids.length - 1)), marcar };
}

/**
 * "Nesta página" dos termos: as seções numeradas do documento aberto, parado ao rolar (sticky na web) e com a seção visível
 * destacada (seleção neutra `superficie3`, negrito e o traço da marca; a cor nunca é o único sinal; `aria-current`). Tocar
 * rola até a seção. Peça própria dos termos (o índice da Ajuda é outro); só no PC, à esquerda do texto: no celular a tela não o monta.
 */
export function IndiceDosTermos({ secoes }: { secoes: readonly SecaoDoDocumento[] }) {
  const { cores, marcaPeca } = useTema();
  const { rolarAte } = useRolagem();
  const { atual, marcar } = useSecaoVisivel(secoes.map((s) => s.id));
  const fixo = useFixoAoRolar();
  if (!secoes.length) return null;
  return (
    <View role="navigation" aria-label="Nesta página" style={[estilos.indice, fixo]}>
      <Texto variante="secao" style={estilos.titulo}>Nesta página</Texto>
      {secoes.map((s, i) => {
        const ativo = i === atual;
        return (
          <Pressable key={s.id} accessibilityRole="button" aria-current={ativo ? 'location' : undefined}
            onPress={() => {
              marcar(i);
              rolarAte([s.id]);
            }}
            style={(estado) => [estilos.topico, ativo ? { backgroundColor: cores.superficie3 } : sobre(estado) && { backgroundColor: cores.superficie2 }]}>
            {ativo ? <View aria-hidden style={[estilos.indicador, { backgroundColor: marcaPeca }]} /> : null}
            <Texto variante="suave" style={{ color: ativo ? cores.texto : cores.textoSuave, fontFamily: ativo ? fontes.semi : fontes.medio }}>{s.rotulo}</Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Parado ao rolar (web: `sticky` na rolagem da `Tela`, com rolagem própria se passar da altura da janela): o índice e a
 * coluna "Versão e aceite" dos termos. O pai precisa de `alignItems: 'flex-start'`, senão a coluna estica e não para.
 */
export function useFixoAoRolar(): ViewStyle {
  const { height } = useWindowDimensions();
  // `sticky` e `overflowY` não estão no tipo do React Native; o react-native-web os passa direto ao CSS.
  return (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), maxHeight: height - espaco(4), overflowY: 'auto' } : {}) as unknown as ViewStyle;
}

const estilos = StyleSheet.create({
  // Os mesmos números do índice da Ajuda: a família de "Nesta página" igual nas duas telas.
  indice: { width: LARGURA_DO_INDICE_DOS_TERMOS, alignSelf: 'flex-start', gap: 2, padding: 4 },
  titulo: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
  topico: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), borderRadius: RAIO },
  indicador: { position: 'absolute', left: 0, top: '50%', marginTop: -8, width: 3, height: 16, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
});
