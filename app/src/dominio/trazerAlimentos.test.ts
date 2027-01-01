import { configuracaoDosAlimentos, csvDoTextoColado, resumoDosAlimentos, separadaPorVirgula } from './trazerAlimentos';

const COLUNAS = ['nome', 'quantidade', 'unidade', 'kcal', 'proteina', 'carboidrato', 'gordura'];
const colunas = (campos: readonly string[]) => ({
  aba: 0, linhaDoCabecalho: 1, colunas: campos.map((campo) => `Coluna ${campo}`),
  sugestoes: campos.map((campo, coluna) => ({ campo, coluna, confianca: 'EXATA' as const })),
});

describe('texto colado da planilha', () => {
  it('a colagem com tabulação vira CSV com ponto e vírgula, e a vírgula decimal continua na célula', () => {
    expect(csvDoTextoColado('Nome\tKcal\r\nPão "francês"\t1,5\r\n\r\n')).toBe('"Nome";"Kcal"\n"Pão ""francês""";"1,5"');
  });

  it('o que já é CSV vai como veio', () => {
    expect(csvDoTextoColado('nome;kcal\nAveia;389\n')).toBe('nome;kcal\nAveia;389');
  });
});

describe('texto separado por vírgula', () => {
  it('é recusado: a vírgula decimal viraria outra coluna e o número entraria errado', () => {
    expect(separadaPorVirgula('nome, kcal, proteina\nBarra, 95, 1,5')).toBe(true);
    expect(separadaPorVirgula('nome;kcal;proteina\nBarra;95;1,5')).toBe(false);
    expect(separadaPorVirgula('nome\tkcal\nPão, francês\t1,5')).toBe(false);
    expect(separadaPorVirgula('nome\nAveia')).toBe(false);
  });
});

describe('colunas reconhecidas', () => {
  it('com as obrigatórias, monta a configuração que não mexe em quem já existe', () => {
    const { configuracao, faltando } = configuracaoDosAlimentos(colunas(COLUNAS));
    expect(faltando).toEqual([]);
    expect(configuracao).toMatchObject({ aba: 0, linhaDoCabecalho: 1, chave: 'nome', existentes: 'IGNORAR' });
    expect(configuracao.mapeamento).toEqual({ nome: 0, quantidade: 1, unidade: 2, kcal: 3, proteina: 4, carboidrato: 5, gordura: 6 });
  });

  it('diz qual coluna obrigatória faltou, sem chutar', () => {
    expect(configuracaoDosAlimentos(colunas(['nome', 'kcal'])).faltando).toEqual(['Quantidade', 'Unidade', 'Proteína', 'Carboidrato', 'Gordura']);
  });

  it('a coluna de nome só parecido é apontada para a pessoa conferir (não há desfazer)', () => {
    const lidas = colunas(COLUNAS);
    const sugestoes = lidas.sugestoes.map((s) => (s.campo === 'gordura' ? { ...s, confianca: 'PARECIDA' as const } : s));
    expect(configuracaoDosAlimentos({ ...lidas, sugestoes }).aConferir).toEqual(['A coluna “Coluna gordura” foi lida como Gordura.']);
    expect(configuracaoDosAlimentos(lidas).aConferir).toEqual([]);
  });
});

describe('resumo', () => {
  it('diz o que entra, o que já existe e o que tem erro', () => {
    expect(resumoDosAlimentos({ novos: 1, ignorados: 0, comErro: 0 })).toBe('1 alimento novo');
    expect(resumoDosAlimentos({ novos: 3, ignorados: 2, comErro: 1 })).toBe('3 alimentos novos · 2 já existem · 1 linha com erro');
  });
});
