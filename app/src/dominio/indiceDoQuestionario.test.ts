import type { ConteudoQuestionario, PerguntaAtualizacao } from '../api/tipos';
import { arranjoDoEditor, chaveDaSecao, itensDoIndice, itemVisivel, quantasPerguntas, secaoDaChave } from './indiceDoQuestionario';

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
