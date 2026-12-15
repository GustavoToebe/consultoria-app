import type { PerguntaAtualizacao } from '../api/tipos';
import { cartoesDaSecao, colunasDasRespostas, graficoDosDias, linhasDosCartoes, segmentosDaNota, TEXTO_LONGO } from './respostasDaRevisao';

const p = (id: string, tipo: PerguntaAtualizacao['tipo'], extra: Partial<PerguntaAtualizacao> = {}): PerguntaAtualizacao =>
  ({ id, tipo, rotulo: id, obrigatoria: false, ...extra });

describe('cartoesDaSecao', () => {
  const secao = { perguntas: [
    p('naoResp', 'TEXTO'), p('nota', 'NOTA'), p('escondida', 'TEXTO'), p('longo', 'TEXTO_LONGO'), p('curto', 'TEXTO'),
    p('dias', 'NOTAS_POR_DIA', { dias: [1, 2] }),
  ] };
  const respostas = { nota: 3, longo: 'x'.repeat(TEXTO_LONGO + 1), curto: 'ok', dias: { 1: 8 } };
  const cartoes = cartoesDaSecao(secao, respostas, new Set(['escondida']), null, [{ perguntaId: 'nota' }, { perguntaId: 'naoResp' }, { perguntaId: null }]);

  test('objetivas na ordem do questionário, depois o texto longo, e "Não respondeu" e "Não se aplica" no fim', () => {
    expect(cartoes.map((c) => c.p.id)).toEqual(['nota', 'curto', 'dias', 'longo', 'naoResp', 'escondida']);
    expect(cartoes.map((c) => c.apagado)).toEqual([false, false, false, false, true, true]);
    expect(cartoes.map((c) => c.longo)).toEqual([false, false, false, true, false, false]);
  });
  test('texto acima de 80 e notas por dia ocupam a linha; o resto é curto', () => {
    expect(cartoes.map((c) => c.largo)).toEqual([false, false, true, true, false, false]);
  });
  test('fotos sem nenhuma enviada: "Não respondeu", no fim', () => {
    const c = cartoesDaSecao({ perguntas: [p('a', 'FOTOS'), p('b', 'FOTOS'), p('t', 'TEXTO')] }, { a: [], b: ['f1'], t: 'x' }, new Set(), null);
    expect(c.map((x) => [x.p.id, x.lida?.forma])).toEqual([['b', 'fotos'], ['t', 'texto'], ['a', 'vazia']]);
  });
  test('ponto de atenção só na resposta dada da pergunta do fato', () => {
    expect(cartoes.filter((c) => c.atencao).map((c) => c.p.id)).toEqual(['nota']);
  });
});

describe('colunasDasRespostas', () => {
  test('1 no estreito, de 2 a 4 conforme a largura', () => {
    expect([0, 300, 492, 800, 1100, 3000].map(colunasDasRespostas)).toEqual([1, 1, 2, 3, 4, 4]);
  });
});

describe('linhasDosCartoes', () => {
  const c = (id: string, largo = false) => ({ id, largo });
  test('sem buraco: curtos divididos por igual, largo sozinho', () => {
    const linhas = linhasDosCartoes([c('a'), c('b'), c('c'), c('d'), c('e'), c('L', true), c('f')], 4);
    expect(linhas.map((l) => l.map((x) => x.id).join(''))).toEqual(['abc', 'de', 'L', 'f']);
  });
  test('vazio', () => expect(linhasDosCartoes([], 3)).toEqual([]));
});

describe('segmentosDaNota', () => {
  test('acende pela posição na escala', () => {
    expect(segmentosDaNota(10).acesos).toBe(10);
    expect(segmentosDaNota(0).acesos).toBe(0);
    expect(segmentosDaNota(3, 1, 5).acesos).toBe(5);
    expect(segmentosDaNota(7).tons).toEqual(['perigo', 'perigo', 'perigo', 'atencao', 'atencao', 'atencao', 'sucesso', 'sucesso', 'sucesso', 'sucesso']);
  });
});

describe('graficoDosDias', () => {
  test('todos respondidos: altura pela nota, tom pela escala e a média', () => {
    const g = graficoDosDias([1, 2, 3], { 1: 10, 2: 5, 3: 0 });
    expect(g.colunas.map((c) => [c.nota, c.altura, c.tom])).toEqual([[10, 1, 'sucesso'], [5, 0.5, 'atencao'], [0, 0, 'perigo']]);
    expect(g.media).toBe(5);
    expect(g.respondidos).toBe(3);
  });
  test('alguns vazios: o dia sem resposta é coluna vazia e não entra na média', () => {
    const g = graficoDosDias([1, 2, 3, 4, 5, 6], { 1: 10, 2: 10, 3: 10, 4: 10, 5: null, 6: 'x' });
    expect(g.colunas.map((c) => c.nota)).toEqual([10, 10, 10, 10, null, null]);
    expect(g.colunas[4].tom).toBeNull();
    expect(g.media).toBe(10);
    expect(g.respondidos).toBe(4);
  });
  test('nenhum respondido (e resposta que não é objeto): média nula', () => {
    expect(graficoDosDias([1, 2], {}).media).toBeNull();
    expect(graficoDosDias([1, 2], null)).toMatchObject({ media: null, respondidos: 0 });
    expect(graficoDosDias([1], { 1: 11 }).colunas[0].nota).toBeNull();
  });
});
