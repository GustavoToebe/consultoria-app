import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ajustarTexto, escreveNaFonte, larguraDoTexto, type Arte, type FormatoDaArte, type TextoAjustado, type TextoDaArte } from './arte';
import { arteDaComparacao, problemaDoTitulo, proporcaoDoQuadro, type OpcoesDaArte } from './comparacaoDeFotos';
import type { Tamanho } from './enquadramento';

/** Os mesmos casos rodam na API (`ArteTest`): a prévia e o arquivo só batem enquanto as duas contas derem igual. */
const casos = JSON.parse(readFileSync(resolve(__dirname, '../../../api/src/test/resources/paridade-arte/arte-casos.json'), 'utf8')) as {
  textos: { entrada: TextoDaArte; esperado: TextoAjustado }[];
  artes: { formato: FormatoDaArte; quantidade: number; opcoes: OpcoesDaArte; esperado: Arte }[];
  proporcoes: { nome: string; fotos: Tamanho[]; inteira: number; esperado: number }[];
  titulos: { titulo: string; fonte: OpcoesDaArte['fonteDaMarca']; esperado: string | null }[];
};

describe('arte: paridade com o servidor', () => {
  it.each(casos.textos.map((c) => [c.entrada.texto.slice(0, 30), c] as const))('texto "%s"', (_, { entrada, esperado }) => {
    expect(ajustarTexto(entrada)).toEqual(esperado);
  });

  it.each(casos.artes.map((c) => [`${c.formato} ${c.quantidade} ${c.opcoes.moldura ?? 'sem moldura'}`, c] as const))('%s', (_, c) => {
    expect(arteDaComparacao(c.formato, c.quantidade, c.opcoes)).toEqual(c.esperado);
  });

  it.each(casos.proporcoes.map((c) => [c.nome, c] as const))('proporção: %s', (_, c) => {
    expect(proporcaoDoQuadro(c.fotos, c.inteira)).toBe(c.esperado);
  });

  it.each(casos.titulos.map((c) => [c.titulo, c] as const))('título "%s"', (_, c) => {
    expect(problemaDoTitulo(c.titulo, c.fonte)).toBe(c.esperado);
  });

  it('a tabela de larguras é a mesma dos dois lados', () => {
    const daApi = readFileSync(resolve(__dirname, '../../../api/src/main/resources/arte/larguras-das-fontes.json'), 'utf8');
    const doApp = readFileSync(resolve(__dirname, './largurasDasFontes.json'), 'utf8');
    expect(JSON.parse(doApp)).toEqual(JSON.parse(daApi));
  });
});

describe('arte: texto', () => {
  const t: TextoDaArte = {
    tipo: 'texto', lugar: { x: 0, y: 0, largura: 400, altura: 100 }, texto: '', fonte: 'TEXTO', cor: '#000000', maximo: 80, minimo: 20, linhas: 2,
  };

  it('usa o maior tamanho que cabe e nunca passa do lugar', () => {
    const curto = ajustarTexto({ ...t, texto: 'Oi' });
    expect(curto).toMatchObject({ tamanho: 80, cortado: false });
    const longo = ajustarTexto({ ...t, texto: 'Noventa dias de evolução' });
    expect(longo.tamanho).toBeLessThan(80);
    for (const l of longo.linhas) {
      expect(larguraDoTexto(l.texto, 'TEXTO') * longo.tamanho).toBeLessThanOrEqual(400_000);
      expect(l.base).toBeGreaterThan(0);
      expect(l.base).toBeLessThan(100);
    }
  });

  it('o que não cabe nem no menor tamanho sai com reticências', () => {
    const r = ajustarTexto({ ...t, texto: 'palavra '.repeat(40) });
    expect(r).toMatchObject({ tamanho: 20, cortado: true });
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas[1].texto.endsWith('…')).toBe(true);
  });

  it('português em todas as fontes; emoji, não', () => {
    expect(escreveNaFonte('Evolução em três meses: já são 90!', 'GOTICA')).toBe(true);
    expect(escreveNaFonte('Força 💪', 'PADRAO')).toBe(false);
  });
});
