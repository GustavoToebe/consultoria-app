import { Asset } from 'expo-asset';
import * as Font from 'expo-font';

import { lerComoDataUri } from '../../../pdf/logo';
import type { ArteDoElo } from '../../../ui/artesDoElo';
import { ARTES, FONTES, lerLetras, type EstiloCarregado, type Imagem, type PedidoDoEstilo } from './artes';
import type { Familia } from './letra';

const guardados = new Map<string, Promise<string>>();

/** O arquivo como `data:`: o SVG vira imagem na exportação, e lá dentro nenhum endereço de fora carrega. Falha não fica guardada. */
function comoDataUri(chave: string, modulo: number): Promise<string> {
  const pronto = guardados.get(chave);
  if (pronto) return pronto;
  const lendo = (async () => {
    const resposta = await fetch(Asset.fromModule(modulo).uri, { credentials: 'omit' });
    const lido = resposta.ok ? await lerComoDataUri(await resposta.blob()) : null;
    if (!lido) throw new Error('arte não lida');
    return lido;
  })();
  guardados.set(chave, lendo);
  lendo.catch(() => guardados.delete(chave));
  return lendo;
}

const daFonte = (f: Familia) => comoDataUri(f, FONTES[f] as number);

/** Web: baixa só o que o estilo da vez usa. A fonte entra na página (prévia) e fica guardada para o PNG (`fontesDoSvg`). */
export async function carregarEstilo({ artes, familias, letras }: PedidoDoEstilo): Promise<EstiloCarregado> {
  const [imagens, alfabeto] = await Promise.all([
    Promise.all(artes.map(async (a) => [a, await comoDataUri(a, ARTES[a])] as const)),
    letras ? lerLetras() : null,
    Font.loadAsync(Object.fromEntries(familias.map((f) => [f, FONTES[f]]))),
    ...familias.map(daFonte),
  ]);
  return { imagens: Object.fromEntries(imagens), letras: alfabeto };
}

/** A arte do elo como `data:`, pelo mesmo motivo. Rejeita se não abrir. */
export const carregarArteDoElo = ({ nome, modulo }: ArteDoElo): Promise<Imagem> => comoDataUri(`elos/${nome}`, modulo);

/** As `@font-face` das famílias que o desenho usa: o SVG como imagem não enxerga as da página. A que não vier sai na fonte do sistema (as do estilo já estão guardadas). */
export async function fontesDoSvg(svg: SVGSVGElement): Promise<string> {
  const usadas = new Set([...svg.querySelectorAll('text')].map((t) => t.style.fontFamily.replace(/["']/g, '')).filter((f): f is Familia => f in FONTES));
  const faces = await Promise.all([...usadas].map((f) => daFonte(f).then((uri) => `@font-face{font-family:"${f}";src:url(${uri})}`, () => '')));
  return faces.join('');
}
