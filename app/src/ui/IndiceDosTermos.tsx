import { useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { LARGURA_DO_INDICE_DOS_TERMOS } from '../dominio/colunasDosTermos';
import { secaoAtiva, type SecaoDoDocumento } from '../dominio/termos';
import { espaco } from '../tema/tokens';
import { IndiceDeSecoes, type ItemDeSecao } from './IndiceDeSecoes';
import { useRolagem } from './RolagemComTopo';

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
 * "Nesta página" dos termos no cartão das três telas (`IndiceDeSecoes`, como no editor de questionário e na Ajuda): as
 * seções numeradas do documento aberto (o número no quadradinho, o título ao lado; o nome acessível é o do texto, "1. O
 * que é este aplicativo"), parado ao rolar e nunca além da base da janela (`fixo`), com a seção visível destacada (fundo
 * tonal, barra de 2 px, peso e `aria-current`). Tocar rola até a seção. Só no PC, à esquerda do texto: no celular a tela
 * não o monta.
 */
export function IndiceDosTermos({ secoes }: { secoes: readonly SecaoDoDocumento[] }) {
  const { rolarAte } = useRolagem();
  const { atual, marcar } = useSecaoVisivel(secoes.map((s) => s.id));
  if (!secoes.length) return null;
  return (
    <IndiceDeSecoes itens={itensDoIndice(secoes)} atual={atual} aria="Nesta página" fixo={espaco(2)} style={{ width: LARGURA_DO_INDICE_DOS_TERMOS }}
      aoEscolher={(i) => {
        marcar(i);
        rolarAte([secoes[i].id]);
      }} />
  );
}

const itensDoIndice = (secoes: readonly SecaoDoDocumento[]): ItemDeSecao[] => secoes.map((s) => {
  const numerada = /^(\d+)\.\s+(.+)$/.exec(s.rotulo);
  return numerada ? { chave: s.id, numero: Number(numerada[1]), titulo: numerada[2], rotulo: s.rotulo } : { chave: s.id, titulo: s.rotulo };
});

/** O índice de um documento, com o nome dele no lugar do "Nesta página" (os dois documentos estão na página ao mesmo tempo). */
function IndiceDoDocumento({ titulo, secoes }: { titulo: string; secoes: readonly SecaoDoDocumento[] }) {
  const { rolarAte } = useRolagem();
  const { atual, marcar } = useSecaoVisivel(secoes.map((s) => s.id));
  if (!secoes.length) return null;
  return (
    <IndiceDeSecoes itens={itensDoIndice(secoes)} atual={atual} titulo={titulo} aria={`Nesta página: ${titulo}`} style={{ width: '100%' }}
      aoEscolher={(i) => {
        marcar(i);
        rolarAte([secoes[i].id]);
      }} />
  );
}

/**
 * Os índices dos documentos lado a lado (tela larga, `dominio/colunasDosTermos`, arranjo `lado`): um cartão por documento,
 * empilhados na coluna da esquerda, parada ao rolar e com rolagem própria se passar da janela. Cada cartão destaca a seção
 * visível do documento dele e rola até a seção tocada.
 */
export function IndicesDosTermos({ documentos, largura = LARGURA_DO_INDICE_DOS_TERMOS }: {
  documentos: readonly { id: string; titulo: string; secoes: readonly SecaoDoDocumento[] }[];
  /** A coluna dos índices (`colunasDosTermos`: 260, ou mais com as colunas de texto no teto). */
  largura?: number;
}) {
  const fixo = useFixoAoRolar();
  if (!documentos.some((d) => d.secoes.length)) return null;
  return (
    <View testID="indices-dos-termos" style={[{ width: largura, flexShrink: 0, alignSelf: 'flex-start', gap: espaco(2) }, fixo]}>
      {documentos.map((d) => <IndiceDoDocumento key={d.id} titulo={d.titulo} secoes={d.secoes} />)}
    </View>
  );
}

/**
 * Parado ao rolar (web: `sticky` na rolagem da `Tela`, com rolagem própria se passar da altura da janela): a
 * coluna "Versão e aceite" dos termos. O pai precisa de `alignItems: 'flex-start'`, senão a coluna estica e não para.
 */
export function useFixoAoRolar(): ViewStyle {
  const { height } = useWindowDimensions();
  // `sticky` e `overflowY` não estão no tipo do React Native; o react-native-web os passa direto ao CSS.
  return (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), maxHeight: height - espaco(4), overflowY: 'auto' } : {}) as unknown as ViewStyle;
}
