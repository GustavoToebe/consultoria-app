import type { ConteudoQuestionario, PerguntaAtualizacao } from '../api/tipos';
import { arranjoDoEditor, chaveDaSecao, colunasDoQuestionario, itensDoIndice, itemVisivel, quantasPerguntas, secaoDaChave } from './indiceDoQuestionario';

const p = (id: string): PerguntaAtualizacao => ({ id, tipo: 'TEXTO', rotulo: `Pergunta ${id}`, obrigatoria: false });
const conteudo: ConteudoQuestionario = {
  formato: 2, instrucoes: ['Leia antes.'],
  secoes: [{ uid: 's1', titulo: 'Saúde', perguntas: [p('a'), p('b')] }, { uid: 's2', titulo: '  ', perguntas: [] }, { uid: 's3', titulo: 'Rotina', perguntas: [p('c')] }],
};

describe('arranjoDoEditor', () => {
  // 07/12 (Gustavo): abaixo de ~1280 o índice vira lista suspensa; abaixo de ~1024 a prévia vira a aba. Antes, 1000 e 1440.
  it('só editor abaixo de 1024, editor + prévia de 1024 a < 1280 e três colunas de 1280 em diante', () => {
    expect(arranjoDoEditor(1023, true)).toBe('simples');
    expect(arranjoDoEditor(1024, true)).toBe('previa');
    expect(arranjoDoEditor(1279, true)).toBe('previa');
    expect(arranjoDoEditor(1280, true)).toBe('tres');
    expect(arranjoDoEditor(3300, true)).toBe('tres');
  });
  it('antes da medida e fora da web (celular, tablet nativo) nada muda', () => {
    expect(arranjoDoEditor(null, true)).toBe('simples');
    expect(arranjoDoEditor(2000, false)).toBe('simples');
  });
});

describe('itensDoIndice', () => {
  it('Instruções e cada seção com a contagem; sem título vira "Seção N"; sem erro, sem pendência', () => {
    const itens = itensDoIndice(conteudo);
    expect(itens.map((i) => [i.titulo, i.meta, i.pendencia])).toEqual([
      ['Instruções', '1 instrução', null], ['Saúde', '2 perguntas', null], ['Seção 2', 'Sem pergunta', null], ['Rotina', '1 pergunta', null],
    ]);
    expect(itens[2].chave).toBe(chaveDaSecao(1));
    expect(itensDoIndice({ ...conteudo, instrucoes: [] })[0].meta).toBe('Sem instrução');
  });
  it('conta as obrigatórias só onde o tipo aceita; título com emoji fica como está', () => {
    const c: ConteudoQuestionario = {
      formato: 2, instrucoes: ['a', 'b'],
      secoes: [{ uid: 's1', titulo: '✅ Alimentar', perguntas: [{ ...p('a'), obrigatoria: true }, { ...p('b'), obrigatoria: true }, p('c'), { ...p('d'), tipo: 'INFORMATIVO', obrigatoria: true }] }],
    };
    expect(itensDoIndice(c).map((i) => [i.titulo, i.meta])).toEqual([['Instruções', '2 instruções'], ['✅ Alimentar', '4 perguntas · 2 obrigatórias']]);
  });
  it('a pendência cai no item certo (pergunta, título da seção, instrução), agrupada e sem repetir o que vem duas vezes', () => {
    const erros = [
      { caminho: 'secoes[2].perguntas[0].rotulo', mensagem: 'Pergunta sem texto.' },
      { caminho: 'secoes[2].perguntas[0].rotulo', mensagem: 'Pergunta sem texto.' },
      { caminho: 'secoes[2].titulo', mensagem: 'Seção sem título.' },
      { caminho: 'secoes[1].perguntas', mensagem: 'Seção sem pergunta.' },
      { caminho: 'instrucoes[0]', mensagem: 'Instrução vazia.' },
      { caminho: 'nome', mensagem: 'Questionário sem nome.' },
    ];
    expect(itensDoIndice(conteudo, erros).map((i) => i.pendencia)).toEqual([
      '1 instrução vazia', null, '1 seção sem pergunta', '1 pergunta sem texto; 1 seção sem título',
    ]);
  });
});

describe('chaves', () => {
  it('a chave da seção devolve a posição; a das Instruções, nula', () => {
    expect(secaoDaChave(chaveDaSecao(4))).toBe(4);
    expect(secaoDaChave('instrucoes')).toBeNull();
    expect(quantasPerguntas(0)).toBe('Sem pergunta');
  });
});

describe('itemVisivel', () => {
  it('o último cujo topo passou da linha; antes de todos, o primeiro', () => {
    expect(itemVisivel([100, 500, 900], 120, false)).toBe(0);
    expect(itemVisivel([-400, 80, 900], 120, false)).toBe(1);
    expect(itemVisivel([300, 500], 120, false)).toBe(0);
  });
  it('no fim da rolagem, o último (seção curta no fim nunca chega à linha)', () => {
    expect(itemVisivel([-900, -200, 400], 120, true)).toBe(2);
    expect(itemVisivel([], 120, true)).toBe(0);
  });
});

describe('colunasDoQuestionario', () => {
  // 07/12 (Gustavo): índice 240, prévia de 520 a 600 e o editor com todo o resto, sem teto (antes 260, 440 a 720 e 1100).
  it('três colunas: índice 240, prévia de 520 a 600 e o editor com o resto; a linha enche a área', () => {
    // 1920 com o menu aberto (~1633 de área).
    expect(colunasDoQuestionario(1633, 'tres')).toEqual({ indice: 240, editor: 825, previa: 520, vao: 24, sobra: 0 });
    // 2560 com o menu aberto (~2273): a prévia já perto do máximo.
    expect(colunasDoQuestionario(2273, 'tres')).toEqual({ indice: 240, editor: 1390, previa: 595, vao: 24, sobra: 0 });
    // 3440: a prévia para em 600 e o editor fica com tudo (nenhuma sobra fora da linha).
    expect(colunasDoQuestionario(3089, 'tres')).toMatchObject({ editor: 2201, previa: 600, sobra: 0 });
    // Logo no limiar: a prévia no mínimo.
    expect(colunasDoQuestionario(1280, 'tres')).toMatchObject({ editor: 472, previa: 520 });
  });

  it('editor + prévia (sem a coluna do índice): um vão só; fração vai para a sobra', () => {
    expect(colunasDoQuestionario(1024, 'previa')).toEqual({ indice: 0, editor: 480, previa: 520, vao: 24, sobra: 0 });
    expect(colunasDoQuestionario(1249.5, 'previa')).toMatchObject({ editor: 705, previa: 520, sobra: 0.5 });
  });

  it('colunas + vãos = área em qualquer largura dos dois arranjos; nada negativo nem fora de 520 a 600', () => {
    for (let area = 1024; area <= 5200; area += 7.25) {
      const arranjo = arranjoDoEditor(area, true);
      if (arranjo === 'simples') continue;
      const c = colunasDoQuestionario(area, arranjo);
      const vaos = (arranjo === 'tres' ? 2 : 1) * c.vao;
      expect(c.indice + c.editor + c.previa + vaos + c.sobra).toBeCloseTo(area, 6);
      expect(c.sobra).toBeLessThan(1);
      expect(c.previa).toBeGreaterThanOrEqual(520);
      expect(c.previa).toBeLessThanOrEqual(600);
      expect(c.editor).toBeGreaterThan(0);
    }
  });

  it('fora da linha (área menor que a prévia): nada negativo', () => {
    const c = colunasDoQuestionario(300, 'previa');
    expect(c.editor).toBe(0);
    expect(c.previa).toBe(276);
  });
});
