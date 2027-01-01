import type { ReactNode } from 'react';
import { G, Rect, Text as SvgTexto } from 'react-native-svg';

import { larguraDoTexto } from '../../../dominio/cartaoDoTreino';
import { fontes } from '../../../tema/tokens';
import { AVANCOS, LETRAS_MEDIDAS } from './medidasDasFontes';

/** As famílias dos estilos (uma por arquivo, sem peso nem itálico pedidos à parte: o celular só acha a fonte pelo nome). */
export type Familia = keyof typeof AVANCOS | 'Geist_600SemiBold';
export const GEIST: Familia = fontes.semi as Familia;

/** Largura real do texto na fonte; letra fora da tabela conta como a mais larga possível. */
export function larguraNaFonte(texto: string, familia: Familia, tamanho: number, entre = 0): number {
  const letras = [...texto];
  const vaos = entre * Math.max(0, letras.length - 1);
  if (familia === 'Geist_600SemiBold') return larguraDoTexto(texto, tamanho, 600) + vaos;
  return letras.reduce((s, ch) => s + (AVANCOS[familia][LETRAS_MEDIDAS.indexOf(ch)] ?? 1000), 0) * (tamanho / 1000) + vaos;
}

/** O menor que a letra fica antes de o texto ser cortado com "…". */
const MENOR = 0.5;

export function caber(texto: string, familia: Familia, tamanho: number, largura: number, entre = 0): { texto: string; tamanho: number; entre: number } {
  let cabe = texto;
  while (cabe.length > 2 && larguraNaFonte(cabe, familia, tamanho, entre) * MENOR > largura) cabe = `${cabe.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  const escala = Math.min(1, largura / larguraNaFonte(cabe, familia, tamanho, entre));
  return { texto: cabe, tamanho: tamanho * escala, entre: entre * escala };
}

/** Uma linha de até `largura`: o que não cabe diminui. `contorno`: traço por baixo, para ler sobre a foto. */
export function Letra({ x, y, familia, tamanho, cor, largura = 336, ancora = 'middle', entre = 0, contorno, children }: {
  x: number; y: number; familia: Familia; tamanho: number; cor: string; largura?: number; ancora?: 'start' | 'middle' | 'end'; entre?: number; contorno?: string; children: string;
}) {
  const c = caber(children, familia, tamanho, largura, entre);
  const comum = { x, y, fontFamily: familia, fontSize: c.tamanho, textAnchor: ancora, letterSpacing: c.entre };
  return (
    <>
      {contorno ? <SvgTexto {...comum} fill="none" stroke={contorno} strokeOpacity={0.55} strokeWidth={3} strokeLinejoin="round">{c.texto}</SvgTexto> : null}
      <SvgTexto {...comum} fill={cor}>{c.texto}</SvgTexto>
    </>
  );
}

/** O símbolo e "Overtraining", no pé à direita. */
export function Via({ y, cor, simbolo, x = 336 }: { y: number; cor: string; simbolo: string; x?: number }) {
  return (
    <>
      <Letra x={x} y={y} familia={GEIST} tamanho={11.5} cor={cor} ancora="end">Overtraining</Letra>
      {[0, 4.5, 9].map((d) => <Rect key={d} x={x - 92} y={y - 9 + d} width={14} height={3} rx={1} fill={simbolo} />)}
    </>
  );
}

export const Em = ({ x, y, escala = 1, giro = 0, children }: { x: number; y: number; escala?: number; giro?: number; children: ReactNode }) =>
  <G transform={`translate(${x} ${y}) rotate(${giro}) scale(${escala})`}>{children}</G>;

/** Quebra entre palavras quando não cabe numa linha; o que ainda sobrar diminui na própria `Letra`. */
export function emDuasLinhas(texto: string, familia: Familia, tamanho: number, largura: number): [string, string?] {
  if (larguraNaFonte(texto, familia, tamanho) <= largura) return [texto];
  const p = texto.split(' ');
  const maior = (i: number) => Math.max(larguraNaFonte(p.slice(0, i).join(' '), familia, tamanho), larguraNaFonte(p.slice(i).join(' '), familia, tamanho));
  if (p.length < 2) return [texto];
  const corte = p.slice(1).map((_, i) => i + 1).reduce((a, b) => (maior(b) < maior(a) ? b : a));
  // O "·" separa na linha; na quebra, ficaria solto na ponta.
  return [p.slice(0, corte).join(' ').replace(/ ·$/, ''), p.slice(corte).join(' ').replace(/^· /, '')];
}

/** Um tamanho só para as linhas de uma frase: o da que mais precisou diminuir. */
export const tamanhoDasLinhas = (linhas: readonly (string | undefined)[], familia: Familia, tamanho: number, largura: number) =>
  Math.min(...linhas.map((l) => (l ? caber(l, familia, tamanho, largura).tamanho : tamanho)));

/** Quanto subir a linha de cima com "ç" quando há outra embaixo: a cedilha lia como acento dela ("FIRMÉ"). */
export const folgaDaCedilha = (linhas: readonly string[], altura: number) => (linhas.length > 1 && /ç/i.test(linhas[0]!) ? altura * 0.18 : 0);

/** A descrição do emblema numa linha; a comprida, em duas um pouco menores (`menor`). */
export function Frase({ x = 180, y, familia, tamanho, menor, cor, largura = 320, contorno, children }: {
  x?: number; y: number; familia: Familia; tamanho: number; menor: number; cor: string; largura?: number; contorno?: string; children: string | null;
}) {
  if (!children) return null;
  const linhas = larguraNaFonte(children, familia, tamanho) <= largura * 1.08 ? [children] : emDuasLinhas(children, familia, menor, 0);
  const uma = linhas.length === 1;
  return linhas.map((l, i) => (l ? (
    <Letra key={i} x={x} y={uma ? y : y - menor * 0.42 + i * menor * 1.08} familia={familia} tamanho={uma ? tamanho : menor} cor={cor} largura={largura} contorno={contorno}>{l}</Letra>
  ) : null));
}
