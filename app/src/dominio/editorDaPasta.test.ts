import type { PlanoResumo } from '../api/tipos';
import {
  contagemPublicavel, estadoDaBarra, itensParaPublicar, juntarComE, resumoDosResultados, resumoDasAlteracoes, rotuloDoPublicarAlteracoes, textoDaSaidaDaPasta,
  textoDoResultado, TEXTO_DO_CONFLITO_DO_PLANO, type ResultadoDoItem,
} from './editorDaPasta';

const plano = (id: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: 'a', pastaId: 'p', titulo: `Plano ${id}`, inicio: null, fim: null, ativo: true,
  versaoPublicada: 1, publicadoEm: '2026-12-01T10:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3, ...extra,
});
const todos = () => true;

describe('itensParaPublicar', () => {
  it('junta o que só está na tela e o rascunho do servidor não publicado, na ordem treino, dieta, mobilidade', () => {
    const itens = itensParaPublicar({
      planos: { treino: [plano('t')], dieta: [plano('d', { versaoPublicada: 0 })], mobilidade: [plano('m', { rascunhoAlteradoDepoisDePublicar: true })] },
      aberto: { tipo: 'treino', plano: plano('t') },
      naoSalvos: new Set(['t']),
      podePublicar: todos,
    });
    expect(itens.map((i) => [i.rotulo, i.naoSalvo])).toEqual([['Treino', true], ['Dieta', false], ['Mobilidade', false]]);
    expect(contagemPublicavel(itens)).toBe(3);
  });

  it('o plano aberto vale pelo que a tela tem (mais novo que a lista) e plano publicado sem alteração fica de fora', () => {
    const itens = itensParaPublicar({
      planos: { treino: [plano('t', { rascunhoAlteradoDepoisDePublicar: true, versao: 1 })], dieta: [plano('d')], mobilidade: [] },
      aberto: { tipo: 'treino', plano: plano('t', { versao: 4 }) },
      naoSalvos: new Set(),
      podePublicar: todos,
    });
    expect(itens).toEqual([]);
  });

  it('lista que não chegou só conta o aberto; sem permissão o item fica com o motivo e fora da contagem', () => {
    const itens = itensParaPublicar({
      planos: { treino: null, dieta: null, mobilidade: null },
      aberto: { tipo: 'dieta', plano: plano('d', { versaoPublicada: 0 }) },
      naoSalvos: new Set(),
      podePublicar: (t) => t !== 'dieta',
    });
    expect(itens).toHaveLength(1);
    expect(itens[0].motivo).toBe('Sem permissão para publicar dieta.');
    expect(contagemPublicavel(itens)).toBe(0);
  });

  it('dois pendentes do mesmo tipo levam o título no rótulo', () => {
    const itens = itensParaPublicar({
      planos: { treino: [plano('t1', { versaoPublicada: 0 }), plano('t2', { versaoPublicada: 0 })], dieta: [], mobilidade: [] },
      aberto: { tipo: 'treino', plano: plano('t1', { versaoPublicada: 0 }) },
      naoSalvos: new Set(),
      podePublicar: todos,
    });
    expect(itens.map((i) => i.rotulo).sort()).toEqual(['Treino · Plano t1', 'Treino · Plano t2']);
  });
});

describe('estadoDaBarra (o selo único, 21/12)', () => {
  const item = (tipo: 'treino' | 'dieta', naoSalvo: boolean) => ({ tipo, planoId: tipo, rotulo: tipo === 'treino' ? 'Treino' : 'Dieta', versao: 1, naoSalvo, motivo: null });
  const base = { situacao: 'salvo' as const, salvoAs: null, itens: [], agendados: [], foraDeUso: false, daPasta: true, conferidos: true, publicacao: 'Publicado v3 em 19/10 às 18:32' };

  it('os três estados do pedido', () => {
    expect(estadoDaBarra(base)).toEqual({ texto: 'Tudo publicado', tipo: 'sucesso', explicacao: 'Nada para publicar: o aluno já vê tudo desta pasta. Publicado v3 em 19/10 às 18:32.' });
    expect(estadoDaBarra({ ...base, salvoAs: new Date(2026, 11, 21, 14, 32), itens: [item('treino', false), item('dieta', false)] }))
      .toEqual({ texto: 'Rascunho salvo', tipo: 'neutro', explicacao: 'Salvo às 14:32. Falta publicar: Treino e Dieta.' });
    expect(estadoDaBarra({ ...base, situacao: 'pendente', itens: [item('treino', true), item('dieta', false)] }))
      .toEqual({ texto: 'Alterações não salvas', tipo: 'atencao', explicacao: 'Falta salvar: Treino.' });
  });

  it('a alteração de outra aba também conta, mesmo com o plano aberto salvo', () => {
    expect(estadoDaBarra({ ...base, itens: [item('dieta', true)] })).toMatchObject({ texto: 'Alterações não salvas', explicacao: 'Falta salvar: Dieta.' });
  });

  it('a falha ao salvar vem antes, com a mensagem', () => {
    expect(estadoDaBarra({ ...base, situacao: 'erro', mensagemDeErro: 'Sem conexão.', itens: [item('treino', true)] })).toEqual({ texto: 'Falha ao salvar', tipo: 'perigo', explicacao: 'Sem conexão.' });
    expect(estadoDaBarra({ ...base, situacao: 'conflito' }).tipo).toBe('perigo');
    expect(estadoDaBarra({ ...base, situacao: 'dataInvalida' }).tipo).toBe('perigo');
  });

  it('não diz "Tudo publicado" quando o aluno ainda não vê ou não se sabe', () => {
    expect(estadoDaBarra({ ...base, agendados: ['Treino: agendado para 30/12'] })).toEqual({ texto: 'Publicação agendada', tipo: 'neutro', explicacao: 'Nada para publicar. Treino: agendado para 30/12.' });
    expect(estadoDaBarra({ ...base, foraDeUso: true }).texto).toBe('Fora de uso');
    expect(estadoDaBarra({ ...base, conferidos: false }).texto).toBe('Publicado');
    expect(estadoDaBarra({ ...base, daPasta: false, conferidos: false }).texto).toBe('Tudo publicado');
  });
});

describe('textos', () => {
  it('junta com "e"', () => {
    expect(juntarComE([])).toBe('');
    expect(juntarComE(['Treino'])).toBe('Treino');
    expect(juntarComE(['Treino', 'Dieta', 'Mobilidade'])).toBe('Treino, Dieta e Mobilidade');
  });

  it('rótulo do botão e da janela de saída', () => {
    expect(rotuloDoPublicarAlteracoes(2)).toBe('Publicar alterações (2)');
    expect(rotuloDoPublicarAlteracoes(0)).toBe('Publicar alterações');
    expect(textoDaSaidaDaPasta(['Treino', 'Dieta'])).toBe('Você tem alterações não salvas em Treino e Dieta.');
    expect(textoDaSaidaDaPasta(['Treino', 'Dieta'], 'Plano 16')).toBe('Você tem alterações não salvas na pasta Plano 16.');
    expect(resumoDasAlteracoes(1)).toBe('1 alteração');
    expect(resumoDasAlteracoes(3)).toBe('3 alterações');
    expect(resumoDasAlteracoes(0)).toBe('Alterações não salvas');
    expect(resumoDasAlteracoes(undefined)).toBe('Alterações não salvas');
  });

  it('resultado de cada item', () => {
    expect(textoDoResultado({ tipo: 'publicado', numero: 4 })).toBe('Publicado (versão 4).');
    expect(textoDoResultado({ tipo: 'erros', erros: [{ caminho: 'x', mensagem: 'y' }] })).toBe('Não publicado: 1 erro para corrigir.');
    expect(textoDoResultado({ tipo: 'avisos', avisos: [{ caminho: 'x', mensagem: 'y' }, { caminho: 'z', mensagem: 'w' }] })).toBe('Não publicado ainda: 2 avisos para conferir.');
    expect(textoDoResultado({ tipo: 'conflito' })).toBe(`Não publicado. ${TEXTO_DO_CONFLITO_DO_PLANO}`);
    expect(textoDoResultado({ tipo: 'falha', mensagem: 'Sem conexão.' })).toBe('Não publicado: Sem conexão.');
  });

  it('resumo: tudo, nada e falha parcial', () => {
    const pub: ResultadoDoItem = { tipo: 'publicado', numero: 1 };
    const err: ResultadoDoItem = { tipo: 'erros', erros: [] };
    expect(resumoDosResultados([{ rotulo: 'Treino', resultado: pub }, { rotulo: 'Dieta', resultado: pub }])).toEqual({ texto: 'Publicado: Treino e Dieta.', tom: 'sucesso' });
    expect(resumoDosResultados([{ rotulo: 'Dieta', resultado: err }]).tom).toBe('perigo');
    expect(resumoDosResultados([{ rotulo: 'Treino', resultado: pub }, { rotulo: 'Dieta', resultado: err }]))
      .toEqual({ texto: 'Publicado: Treino. Não publicado: Dieta (confira o motivo).', tom: 'atencao' });
  });
});
