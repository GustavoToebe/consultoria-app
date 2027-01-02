import { useEffect, useRef, useState } from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { LARGURA_DO_INDICE_DOS_TERMOS } from '../dominio/colunasDosTermos';
import { secaoAtiva, type SecaoDoDocumento } from '../dominio/termos';
import { espaco } from '../tema/tokens';
import { IndiceDeSecoes, type ItemDeSecao } from './IndiceDeSecoes';
import { useRolagem } from './RolagemComTopo';
import { SecaoRecolhivel } from './SecaoRecolhivel';
import { useAlturaDaColunaGrudada } from './useAlturaDaColunaGrudada';

/** Teclas que rolam a página à mão (fora de campo e de botão, onde Espaço e Enter são do controle). */
const TECLAS_DE_ROLAR = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

/**
 * Seção ativa (web), lida na rolagem da página (o primeiro ancestral rolável do primeiro h3) a cada quadro, pela regra pura
 * `secaoAtiva` (no topo, o primeiro; depois, o último título que passou da linha de leitura, 30% da altura da janela, que desce até a base no fim
 * da página para nenhuma seção curta ficar sem a vez dela). O toque no índice marca o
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
      const rolagemDaPagina = { rolado: el.scrollTop, falta: el.scrollHeight - el.clientHeight - el.scrollTop };
      setAtual(secaoAtiva(topos, window.innerHeight, rolagemDaPagina, clicado.current));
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
 * que é este aplicativo"), parado ao rolar na lateral e nunca além da base da janela (`fixo`), com a seção visível
 * destacada (fundo tonal, barra de 2 px, peso e `aria-current`). Tocar rola até a seção. À esquerda do texto quando cabe
 * (`dominio/colunasDosTermos`); no estreito a tela usa o `IrParaSecao`.
 */
export function IndiceDosTermos({ secoes }: { secoes: readonly SecaoDoDocumento[] }) {
  const { rolarAte } = useRolagem();
  const { atual, marcar } = useSecaoVisivel(secoes.map((s) => s.id));
  const alturaMaxima = useAlturaDaColunaGrudada();
  if (!secoes.length) return null;
  return (
    <IndiceDeSecoes itens={itensDoIndice(secoes)} atual={atual} aria="Nesta página" fixo={espaco(2)} alturaMaxima={alturaMaxima} style={{ width: LARGURA_DO_INDICE_DOS_TERMOS }}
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

/**
 * O índice em tela estreita (celular, coluna de Configurações em 1280 e 1366): "Ir para seção" recolhível no topo do
 * documento (acordeão da APG, `SecaoRecolhivel`), com a seção visível ao lado do rótulo quando fechado. Aberto, a mesma lista
 * do índice lateral; escolher uma seção fecha a lista e rola até ela.
 */
export function IrParaSecao({ titulo, secoes }: { titulo: string; secoes: readonly SecaoDoDocumento[] }) {
  const { rolarAte } = useRolagem();
  const { atual, marcar } = useSecaoVisivel(secoes.map((s) => s.id));
  const [aberta, setAberta] = useState(false);
  if (!secoes.length) return null;
  return (
    <SecaoRecolhivel titulo="Ir para seção" nivel={2} aberta={aberta} aoMudar={setAberta} resumo={secoes[atual]?.rotulo}>
      <IndiceDeSecoes itens={itensDoIndice(secoes)} atual={atual} titulo={titulo} aria={`Seções: ${titulo}`} style={{ alignSelf: 'stretch' }}
        aoEscolher={(i) => {
          marcar(i);
          setAberta(false);
          rolarAte([secoes[i].id]);
        }} />
    </SecaoRecolhivel>
  );
}

/**
 * Parado ao rolar (web: `sticky` na rolagem da `Tela`, com rolagem própria se passar da altura da janela): a
 * coluna das notas para o advogado, à direita do texto. O pai precisa de `alignItems: 'flex-start'`, senão a coluna estica e não para.
 */
export function useFixoAoRolar(): ViewStyle {
  const altura = useAlturaDaColunaGrudada();
  // `sticky` e `overflowY` não estão no tipo do React Native; o react-native-web os passa direto ao CSS.
  return (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), maxHeight: altura, overflowY: 'auto' } : {}) as unknown as ViewStyle;
}
