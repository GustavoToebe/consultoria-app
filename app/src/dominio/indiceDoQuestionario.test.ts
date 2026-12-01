import type { ConteudoQuestionario, PerguntaAtualizacao } from '../api/tipos';
import { arranjoDoEditor, BLOCO_MAXIMO_DO_QUESTIONARIO, chaveDaSecao, colunasDoQuestionario, itensDoIndice, itemVisivel, quantasPerguntas, secaoDaChave } from './indiceDoQuestionario';

const p = (id: string): PerguntaAtualizacao => ({ id, tipo: 'TEXTO', rotulo: `Pergunta ${id}`, obrigatoria: false });
const conteudo: ConteudoQuestionario = {
  formato: 2, instrucoes: ['Leia antes.'],
  secoes: [{ uid: 's1', titulo: 'Saúde', perguntas: [p('a'), p('b')] }, { uid: 's2', titulo: '  ', perguntas: [] }, { uid: 's3', titulo: 'Rotina', perguntas: [p('c')] }],
};

describe('arranjoDoEditor', () => {
  it('só editor abaixo de 1000, índice de 1000 a < 1440 e três colunas de 1440 em diante', () => {
    expect(arranjoDoEditor(999, true)).toBe('simples');
    expect(arranjoDoEditor(1000, true)).toBe('indice');
    expect(arranjoDoEditor(1439, true)).toBe('indice');
    expect(arranjoDoEditor(1440, true)).toBe('tres');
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
  it('o editor cresce primeiro (prévia em 440) até 1100, depois a prévia até 720; a soma enche a linha até o bloco máximo', () => {
    // 1920 com o menu aberto (~1630 de área): como antes, 882 | 440.
    expect(colunasDoQuestionario(1630, true)).toMatchObject({ indice: 260, editor: 882, previa: 440 });
    // Limitada (1800): 1052 | 440, como antes.
    expect(colunasDoQuestionario(1800, true)).toMatchObject({ editor: 1052, previa: 440 });
    // 2000: o editor já no teto, a prévia cresce.
    expect(colunasDoQuestionario(2000, true)).toMatchObject({ editor: 1100, previa: 592, sobra: 0 });
    expect(BLOCO_MAXIMO_DO_QUESTIONARIO).toBe(2128);
    expect(colunasDoQuestionario(BLOCO_MAXIMO_DO_QUESTIONARIO, true)).toMatchObject({ editor: 1100, previa: 720, sobra: 0 });
    // Acima do bloco (a tela nunca chega aqui, o bloco para em 2128): nada passa dos tetos; a sobra fica de fora.
    expect(colunasDoQuestionario(3000, true)).toMatchObject({ editor: 1100, previa: 720, sobra: 872 });
  });

  it('sem prévia, a regra das colunas do editor (o editor fica com o resto); fração vai para a sobra', () => {
    expect(colunasDoQuestionario(1250.5, false)).toMatchObject({ editor: 966, previa: 0, sobra: 0.5 });
  });
});
