import { exercicio, grupo, sessao } from './exemplosDeTreino.apoioTeste';
import { destinosDoMover, moverParaOutraSessao } from './moverParaOutraSessao';

const nomes = (s: { exercicios: { uid: string }[] }) => s.exercicios.map((e) => e.uid);

describe('mover exercício para outra sessão (R1128-C11)', () => {
  const plano = () => [
    sessao('A', [exercicio('a1'), exercicio('a2', { grupoUid: 'g' }), exercicio('a3', { grupoUid: 'g' })], [grupo('g', 'SUPERSET')], { diaSemana: 1, nome: 'Segunda - Costas' }),
    sessao('B', [exercicio('b1')], [], { diaSemana: 3, nome: 'Peito' }),
    sessao('C', [], [], { nome: '' }),
  ];

  it('sai da origem e entra no fim do destino, com o mesmo uid', () => {
    const p = plano();
    const r = moverParaOutraSessao(p, 0, 0, 1);
    expect(nomes(r[0])).toEqual(['a2', 'a3']);
    expect(r[0].grupos).toEqual(p[0].grupos);
    expect(nomes(r[1])).toEqual(['b1', 'a1']);
    expect(r[2]).toBe(p[2]);
  });

  it('membro de grupo entra solto, e o grupo de 2 que fica com 1 se desfaz na origem', () => {
    const r = moverParaOutraSessao(plano(), 0, 1, 2);
    expect(r[2].exercicios).toEqual([{ ...exercicio('a2'), grupoUid: null }]);
    expect(r[0].grupos).toEqual([]);
    expect(r[0].exercicios.map((e) => e.grupoUid)).toEqual([null, null]);
    expect(r[2].grupos).toEqual([]);
  });

  it('mesma sessão, índice ou destino inexistente: nada muda', () => {
    const p = plano();
    expect(moverParaOutraSessao(p, 0, 0, 0)).toBe(p);
    expect(moverParaOutraSessao(p, 0, 9, 1)).toBe(p);
    expect(moverParaOutraSessao(p, 0, 0, 7)).toBe(p);
    expect(moverParaOutraSessao(p, 5, 0, 1)).toBe(p);
  });

  it('destinos: todas as sessões, a atual desabilitada; uma sessão só não oferece nada', () => {
    expect(destinosDoMover(plano(), 1)).toEqual([
      { rotulo: 'Seg · Costas', detalhe: '3 exercícios', atual: false },
      { rotulo: 'Qua · Peito', detalhe: 'Sessão atual', atual: true },
      { rotulo: 'Sessão 3', detalhe: 'Sem exercícios', atual: false },
    ]);
    expect(destinosDoMover([plano()[1]], 0)).toEqual([]);
  });
});
