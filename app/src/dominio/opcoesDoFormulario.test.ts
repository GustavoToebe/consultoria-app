import { INTERESSES, ORIGENS_INFORMADAS, PREVISOES } from './inscricoes';
import { disposicaoDasOpcoes, rotuloOpcionalDaPergunta } from './opcoesDoFormulario';

// Largura útil do cartão do formulário em 360, 390 e 430 de janela e no computador (1280).
const CELULARES = [294, 324, 364];
const COMPUTADOR = 600;

describe('disposição das opções do formulário público', () => {
  it('textos longos: a pergunta inteira vira lista, mesmo com uma opção curta no meio', () => {
    const academia = ['Academia de bairro', 'Academia de rede (Smart Fit, Blue Fit, Panobianco etc.)', 'Academia de condomínio ou treino em casa'];
    for (const largura of [...CELULARES, COMPUTADOR]) expect(disposicaoDasOpcoes(academia, largura)).toEqual({ forma: 'lista' });
  });

  it('curtas: 2 colunas iguais no celular e 3 na tela larga', () => {
    const rotulos = Object.values(INTERESSES);
    expect(disposicaoDasOpcoes(rotulos, 324)).toEqual({ forma: 'grade', larguraDaColuna: 158, inteiras: [false, false, false, false] });
    expect(disposicaoDasOpcoes(rotulos, COMPUTADOR)).toMatchObject({ larguraDaColuna: 194 });
  });

  it('Sim e Não ficam em duas metades também na tela larga', () => {
    expect(disposicaoDasOpcoes(['Sim', 'Não'], COMPUTADOR)).toMatchObject({ larguraDaColuna: 296 });
  });

  it('a que não cabe na coluna ocupa a linha toda; as outras seguem na grade', () => {
    const rotulos = Object.values(ORIGENS_INFORMADAS);
    for (const largura of [...CELULARES, COMPUTADOR]) {
      const d = disposicaoDasOpcoes(rotulos, largura);
      expect(d.forma === 'grade' && rotulos.filter((_, i) => d.inteiras[i])).toEqual(['Influenciador(a) ou atleta do time']);
    }
    const previsoes = Object.values(PREVISOES);
    const comLetraMaior = disposicaoDasOpcoes(previsoes, 324, 1.4);
    expect(comLetraMaior.forma === 'grade' && comLetraMaior.inteiras[previsoes.indexOf('Ainda não sei')]).toBe(true);
  });
});

it('"(opcional)" aparece uma vez só', () => {
  expect(rotuloOpcionalDaPergunta('Melhor horário')).toBe('Melhor horário (opcional)');
  expect(rotuloOpcionalDaPergunta('Melhor horário (Opcional)')).toBe('Melhor horário (Opcional)');
});
