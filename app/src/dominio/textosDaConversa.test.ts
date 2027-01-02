import { faltaPreencher, juntarAoRascunho, previaDoModelo, textoDaRefeicao, textoDoCompromisso } from './textosDaConversa';

describe('textos da conversa', () => {
  it('escreve a refeição com as opções e não inventa quantidade', () => {
    const item = { uid: 'i', alimentoId: null, nome: 'Arroz', quantidade: 100, unidade: 'g' as const, kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true };
    expect(textoDaRefeicao({
      nome: 'Almoço', horario: '12:00', observacao: null,
      opcoes: [{ uid: 'a', rotulo: 'Opção A', itens: [item] }, { uid: 'b', rotulo: 'Opção B', itens: [{ ...item, nome: 'Salada', quantidade: null }] }],
    })).toBe('Almoço · 12:00\nOpção A:\n- Arroz: 100 g\nOpção B:\n- Salada: —');
  });

  it('diz o dia e a hora de Brasília do compromisso', () => {
    expect(textoDoCompromisso('2027-01-06T01:30:00Z')).toBe('O nosso próximo compromisso é no dia 05/01, às 22:30.');
  });

  it('acrescenta ao que já foi escrito', () => {
    expect(juntarAoRascunho('Oi', 'texto')).toBe('Oi\ntexto');
    expect(juntarAoRascunho('  ', 'texto')).toBe('texto');
  });

  it('aponta só as variáveis conhecidas que ficaram sem valor', () => {
    expect(faltaPreencher('Oi {primeiro_nome}, seu {plano} {outra}')).toEqual(['{primeiro_nome}', '{plano}']);
  });

  it('mostra o modelo preenchido, com o que falta à vista', () => {
    expect(previaDoModelo({ cabecalho: 'Aviso', corpo: 'Oi {{1}}, dia {{2}}', rodape: null }, ['Ana', ''])).toBe('Aviso\nOi Ana, dia {{2}}');
  });
});
