/**
 * Formatação do WhatsApp na prévia do layout (Editar layout, 11/12), lida direto do texto, sem passar por HTML: a tela
 * desenha cada trecho com o estilo dele (nada de `innerHTML`). Mesmas regras do `whatsappParaHtml`: ```mono``` primeiro
 * (o miolo fica cru), depois *negrito*, _itálico_ e ~tachado~ só com o marcador colado ao texto e fora de palavra; os três
 * se combinam (`*_oi_*` = negrito e itálico). A quebra de linha fica no texto (`\n`).
 */
export interface EstiloDoTrecho { negrito?: true; italico?: true; tachado?: true; mono?: true }
export interface TrechoDoWhatsApp { texto: string; estilo: EstiloDoTrecho }

type Marca = 'negrito' | 'italico' | 'tachado';
const MARCAS: readonly { marca: Marca; padrao: RegExp }[] = [
  { marca: 'negrito', padrao: /(^|[^\w*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=[^\w*]|$)/ },
  { marca: 'italico', padrao: /(^|[^\w_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=[^\w_]|$)/ },
  { marca: 'tachado', padrao: /(^|[^\w~])~([^\s~](?:[^~\n]*?[^\s~])?)~(?=[^\w~]|$)/ },
];

const mesmoEstilo = (a: EstiloDoTrecho, b: EstiloDoTrecho) =>
  !!a.negrito === !!b.negrito && !!a.italico === !!b.italico && !!a.tachado === !!b.tachado && !!a.mono === !!b.mono;

function juntar(saida: TrechoDoWhatsApp[], texto: string, estilo: EstiloDoTrecho) {
  if (!texto) return;
  const anterior = saida[saida.length - 1];
  if (anterior && mesmoEstilo(anterior.estilo, estilo)) anterior.texto += texto;
  else saida.push({ texto, estilo });
}

function marcar(texto: string, estilo: EstiloDoTrecho, saida: TrechoDoWhatsApp[]) {
  let resto = texto;
  while (resto) {
    // A marca que começa primeiro; o miolo dela é lido de novo, com o estilo somado.
    let melhor: { marca: Marca; m: RegExpExecArray; inicio: number } | null = null;
    for (const { marca, padrao } of MARCAS) {
      const m = padrao.exec(resto);
      if (m && (!melhor || m.index + m[1].length < melhor.inicio)) melhor = { marca, m, inicio: m.index + m[1].length };
    }
    if (!melhor) { juntar(saida, resto, estilo); return; }
    juntar(saida, resto.slice(0, melhor.inicio), estilo);
    marcar(melhor.m[2], { ...estilo, [melhor.marca]: true }, saida);
    resto = resto.slice(melhor.inicio + melhor.m[2].length + 2);
  }
}

export function trechosDoWhatsApp(texto: string): TrechoDoWhatsApp[] {
  if (!texto) return [];
  const saida: TrechoDoWhatsApp[] = [];
  const normalizado = texto.replace(/\r\n?/g, '\n');
  let ultimo = 0;
  for (const m of normalizado.matchAll(/```([\s\S]+?)```/g)) {
    marcar(normalizado.slice(ultimo, m.index), {}, saida);
    juntar(saida, m[1], { mono: true });
    ultimo = m.index + m[0].length;
  }
  marcar(normalizado.slice(ultimo), {}, saida);
  return saida;
}
