import { linhaFormatada, type Trecho } from '../dominio/textoFormatado';
import { LINK_DO_CORPO, rotaInterna } from './leitura';

/**
 * Markdown curto do corpo da novidade, lido em blocos que a tela desenha com `Text` (nunca HTML): parágrafo, título
 * (`## `), lista (`- ` ou `* `), negrito e sublinhado (`dominio/textoFormatado`) e link `[texto](destino)` só para https ou
 * rota interna (outro destino vira texto puro). Imagem, tabela e código ficam de fora de propósito.
 */
export type Pedaco = (Trecho & { link?: undefined }) | { texto: string; link: string; interno: boolean; negrito: false; sublinhado: false };
export type Bloco =
  | { tipo: 'paragrafo'; linhas: Pedaco[][] }
  | { tipo: 'titulo'; pedacos: Pedaco[] }
  | { tipo: 'lista'; itens: Pedaco[][] };

const httpsSeguro = (url: string) => /^https:\/\/[^/\\\s]/i.test(url) && !url.includes('\\');

export function pedacosDaLinha(linha: string): Pedaco[] {
  const pedacos: Pedaco[] = [];
  let inicio = 0;
  for (const m of linha.matchAll(LINK_DO_CORPO)) {
    const antes = linha.slice(inicio, m.index);
    if (antes) pedacos.push(...linhaFormatada(antes));
    const [, texto, destino] = m;
    if (rotaInterna(destino)) pedacos.push({ texto, link: destino, interno: true, negrito: false, sublinhado: false });
    else if (httpsSeguro(destino)) pedacos.push({ texto, link: destino, interno: false, negrito: false, sublinhado: false });
    else pedacos.push(...linhaFormatada(texto));
    inicio = (m.index ?? 0) + m[0].length;
  }
  const resto = linha.slice(inicio);
  if (resto) pedacos.push(...linhaFormatada(resto));
  return pedacos;
}

export function blocosDoMarkdown(corpo: string): Bloco[] {
  const blocos: Bloco[] = [];
  let atual: Bloco | null = null;
  for (const bruta of corpo.replace(/\r\n?/g, '\n').split('\n')) {
    const linha = bruta.trim();
    if (!linha) { atual = null; continue; }
    const titulo = /^#{1,6}\s+(.*)$/.exec(linha);
    const item = /^[-*]\s+(.*)$/.exec(linha);
    if (titulo) {
      blocos.push({ tipo: 'titulo', pedacos: pedacosDaLinha(titulo[1]) });
      atual = null;
    } else if (item) {
      if (atual?.tipo !== 'lista') { atual = { tipo: 'lista', itens: [] }; blocos.push(atual); }
      atual.itens.push(pedacosDaLinha(item[1]));
    } else if (atual?.tipo === 'paragrafo') {
      atual.linhas.push(pedacosDaLinha(linha));
    } else if (atual?.tipo === 'lista') {
      // Continuação do item (linha seguinte sem marcador): junta ao último item.
      atual.itens[atual.itens.length - 1].push({ texto: ' ', negrito: false, sublinhado: false }, ...pedacosDaLinha(linha));
    } else {
      atual = { tipo: 'paragrafo', linhas: [pedacosDaLinha(linha)] };
      blocos.push(atual);
    }
  }
  return blocos;
}
