import { REAIS } from './formatos';
import { fraseQueAtende, limitesDoPlanoDeVenda, linkParaContratar, mensagemParaContratar, PLANOS, planoQueAtende } from './planos';

describe('planos', () => {
  it('preços e limites de hoje', () => {
    expect(PLANOS.map((p) => [p.nome, p.mensal, p.alunos, p.equipe])).toEqual([
      ['Starter', 59.9, 30, 2], ['Premium', 79.9, 50, 5], ['Pro', 189.9, null, 10],
    ]);
    expect(limitesDoPlanoDeVenda(PLANOS[0]!)).toBe('Até 30 alunos\n2 pessoas na equipe');
    expect(limitesDoPlanoDeVenda(PLANOS[2]!)).toBe('Alunos sem limite\n10 pessoas na equipe');
  });

  it.each([
    [0, 1, 'STARTER'], [8, 1, 'STARTER'], [30, 1, 'STARTER'], [31, 1, 'PREMIUM'], [8, 2, 'STARTER'], [8, 3, 'PREMIUM'], [8, 5, 'PREMIUM'],
    [50, 3, 'PREMIUM'], [51, 1, 'PRO'], [8, 6, 'PRO'], [500, 10, 'PRO'],
  ])('%i alunos e %i na equipe: %s', (alunos, equipe, codigo) => {
    expect(planoQueAtende(alunos, equipe)?.codigo).toBe(codigo);
  });

  it('nenhum plano comporta a equipe: sem recomendação', () => {
    expect(planoQueAtende(8, 11)).toBeNull();
  });

  it('a frase do selo: sem aluno não há frase', () => {
    expect(fraseQueAtende(0)).toBeNull();
    expect(fraseQueAtende(1)).toBe('Atende o seu 1 aluno');
    expect(fraseQueAtende(8)).toBe('Atende os seus 8 alunos');
  });

  it('a mensagem diz o plano, a consultoria e o prazo', () => {
    const plano = PLANOS[1]!;
    expect(mensagemParaContratar({ plano, consultoria: 'Consultoria Aurora', ultimoDia: '21/12', terminou: false }))
      .toBe(`Oi! Quero assinar o plano Premium (${REAIS}79,90 por mês) para a Consultoria Aurora. Meu teste vai até 21/12.`);
    expect(mensagemParaContratar({ plano, consultoria: 'Aurora Fit', ultimoDia: '21/12', terminou: true }))
      .toBe(`Oi! Quero assinar o plano Premium (${REAIS}79,90 por mês) para a consultoria Aurora Fit. Meu teste terminou em 21/12.`);
    expect(mensagemParaContratar({ plano: null, consultoria: null, ultimoDia: null, terminou: true }))
      .toBe('Oi! Quero assinar um plano para a minha consultoria.');
    expect(linkParaContratar({ plano: null, consultoria: 'A & B', ultimoDia: null, terminou: false }))
      .toBe(`https://wa.me/5545998108716?text=${encodeURIComponent('Oi! Quero assinar um plano para a consultoria A & B.')}`);
  });
});
