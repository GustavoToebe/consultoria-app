import { agruparComBloco, membrosAposMudar, membrosDoBloco, moverBloco } from './blocoAberto';
import { serie } from './exemplosDeTreino.apoioTeste';

const ws = (uid: string) => serie(uid, { repsMin: 3, repsMax: 6 });
const fs = (uid: string) => serie(uid, { tipo: 'FEEDER', repsMin: 3, repsMax: 5 });
const uidsDosGrupos = (g: ReturnType<typeof agruparComBloco>) => g.map((x) => x.series.map((s) => s.uid).join('+'));

describe('agruparComBloco', () => {
  const series = [fs('f1'), ws('w1'), ws('w2'), ws('w3')];

  test('sem bloco aberto é o agrupar de sempre', () => {
    expect(uidsDosGrupos(agruparComBloco(series, null))).toEqual(['f1', 'w1+w2+w3']);
  });

  test('o bloco aberto não junta com o vizinho igual nem deixa o vizinho entrar nele', () => {
    const g = agruparComBloco(series, ['w1']);
    expect(uidsDosGrupos(g)).toEqual(['f1', 'w1', 'w2+w3']);
    expect(g.map((x) => x.inicio)).toEqual([0, 1, 2]);
  });

  test('membro que não existe mais é ignorado; trechos separados de membros viram blocos separados', () => {
    expect(uidsDosGrupos(agruparComBloco(series, ['x']))).toEqual(['f1', 'w1+w2+w3']);
    expect(uidsDosGrupos(agruparComBloco(series, ['f1', 'w3']))).toEqual(['f1', 'w1+w2', 'w3']);
  });
});

describe('membrosDoBloco', () => {
  const series = [fs('f1'), ws('w1'), ws('w2')];

  test('vale o congelado enquanto tem a série aberta', () => {
    expect(membrosDoBloco(series, 'w1', ['w1'])).toEqual(['w1']);
  });

  test('sem congelado (bloco recém-aberto) ou sem a série aberta nele, é o grupo do agrupar', () => {
    expect(membrosDoBloco(series, 'w2', null)).toEqual(['w1', 'w2']);
    expect(membrosDoBloco(series, 'w2', ['f1'])).toEqual(['w1', 'w2']);
  });

  test('aberta nula ou desconhecida = o primeiro grupo; sem séries, nulo', () => {
    expect(membrosDoBloco(series, null, null)).toEqual(['f1']);
    expect(membrosDoBloco(series, 'sumiu', null)).toEqual(['f1']);
    expect(membrosDoBloco([], null, null)).toBeNull();
  });
});

describe('membrosAposMudar', () => {
  test('ficam os que existem, entram as séries novas (o "+" do bloco) e saem as pedidas', () => {
    const antes = [ws('w1'), ws('w2'), fs('f1')];
    const depois = [ws('w1'), ws('w2'), ws('w9'), fs('f1')];
    expect(membrosAposMudar(antes, depois, ['w1', 'w2'])).toEqual(['w1', 'w2', 'w9']);
    expect(membrosAposMudar(antes, [ws('w1'), fs('f1')], ['w1', 'w2'])).toEqual(['w1']);
    expect(membrosAposMudar(antes, antes, ['w1', 'w2'], ['w2'])).toEqual(['w1']);
  });
});

describe('moverBloco', () => {
  test('troca o bloco da tela de lugar com o vizinho; fora dos limites, nada muda', () => {
    const series = [fs('f1'), ws('w1'), ws('w2')];
    const grupos = agruparComBloco(series, ['w1']);
    expect(moverBloco(series, grupos, 1, -1).map((s) => s.uid)).toEqual(['w1', 'f1', 'w2']);
    expect(moverBloco(series, grupos, 0, -1)).toBe(series);
  });
});
