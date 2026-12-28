import type { ComoEuTrabalho } from '../api/tipos';
import { combinadosDaSecao, combinadosDeExemplo, comSecao, erroComALinha, erroDaSecao, erroDoCombinado, exemploDaSecao, juntarTextos, linhasDoTexto, perguntasQueFaltam, quantasSugestoes, recusaDoCombinado, SUGESTAO_DE_EXEMPLO, usoDosCombinados } from './comoEuTrabalho';

const METODO: ComoEuTrabalho = {
  secoes: [
    { secao: 'DIVISAO', titulo: 'Divisão de treino', texto: 'Divisão ABC.', versao: 'a' },
    { secao: 'VOLUME', titulo: 'Volume e séries', texto: '', versao: '0' },
  ],
  total: 1, maximo: 100,
  comecoRapido: [
    { secao: 'DIVISAO', pergunta: 'Como divide?', opcoes: ['Divisão ABC.', 'Divisão ABCD.'] },
    { secao: 'VOLUME', pergunta: 'Quantas séries?', opcoes: ['2 séries.', '3 séries.', '4 séries.'] },
  ],
};

describe('Como eu trabalho', () => {
  it('as linhas são as que a API guarda: sem vazia, espaço sobrando nem repetida', () => {
    expect(linhasDoTexto(' 3  séries \n\n\r\n3 SERIES\nDescanso')).toEqual(['3 séries', 'Descanso']);
    expect(linhasDoTexto(' \n ')).toEqual([]);
    expect(combinadosDaSecao({ texto: '' })).toBe(0);
  });

  it('a seção aponta a linha comprida e o teto da consultoria', () => {
    const vazia = METODO.secoes[1];
    expect(erroDaSecao('a\n\nb', vazia, METODO)).toBeNull();
    expect(erroDaSecao(`curta\n${'x'.repeat(241)}`, vazia, METODO)).toMatch(/^Linha 2 \(“x{40}…”\): use até 240 caracteres \(tem 241\)/);
    expect(erroDaSecao('a\nb', vazia, { total: 99, maximo: 100 })).toBe('Cabem 100 combinados na consultoria. Tire 1 linha para salvar.');
    // Acima do teto (gravações ao mesmo tempo), trocar ou tirar linha continua valendo.
    expect(erroDaSecao('outra', { texto: 'uma' }, { total: 102, maximo: 100 })).toBeNull();
  });

  it('o erro da API cita o começo da linha', () => {
    expect(erroComALinha('Linha 2: não escreva nome de aluno.', 'um\n\ndois')).toBe('Linha 2 (“dois”): não escreva nome de aluno.');
    expect(erroComALinha('Linha 9: sem par.', 'um')).toBe('Linha 9: sem par.');
    expect(erroComALinha('Outra mensagem.', 'um')).toBe('Outra mensagem.');
  });

  it('combinado sozinho: vazio, comprido e a recusa no teto', () => {
    expect(erroDoCombinado('  ')).toBe('Escreva o combinado.');
    expect(erroDoCombinado('a'.repeat(241))).toContain('241');
    expect(erroDoCombinado('ok')).toBeNull();
    expect(recusaDoCombinado('AGENTE_PREFERENCIAS_LIMITE', 'x')).toContain('Como eu trabalho');
    expect(recusaDoCombinado(null, 'x')).toBe('x');
  });

  it('juntar mantém o do servidor e acrescenta só o que falta', () => {
    expect(juntarTextos('A\nB', 'b\nC')).toBe('A\nB\nC');
  });

  it('salvar troca a seção e refaz o total', () => {
    const novo = comSecao(METODO, { ...METODO.secoes[1], texto: '2 séries.\nSem falha', versao: 'n' });
    expect(novo.total).toBe(3);
    expect(novo.secoes[1].versao).toBe('n');
    expect(usoDosCombinados(novo)).toBe('3 de 100 combinados');
  });

  it('o Começo rápido pula o que já tem resposta, e o exemplo vem das respostas prontas', () => {
    expect(perguntasQueFaltam(METODO).map((p) => p.secao)).toEqual(['VOLUME']);
    expect(exemploDaSecao(METODO, 'VOLUME')).toBe('Ex.: 2 séries.\n3 séries.');
    expect(exemploDaSecao(METODO, 'OUTROS')).toBe('Escreva um combinado por linha');
  });

  it('exemplos: a resposta do meio de volume, descanso e dieta, só do que a API devolve', () => {
    expect(combinadosDeExemplo([])).toEqual([]);
    expect(combinadosDeExemplo([
      ...METODO.comecoRapido, { secao: 'DIETA', pergunta: 'Quantas refeições?', opcoes: ['4.', '5.'] }, { secao: 'DIETA', pergunta: 'E as opções?', opcoes: ['Dar trocas.', 'Uma só.'] },
      { secao: 'DESCANSO', pergunta: 'Sem respostas?', opcoes: [] },
    ])).toEqual(['3 séries.', 'Dar trocas.']);
  });

  it('a situação das sugestões no cartão do topo', () => {
    expect(quantasSugestoes({ ativas: true, itens: [] })).toBe('Nada novo');
    expect(quantasSugestoes({ ativas: true, itens: [SUGESTAO_DE_EXEMPLO] })).toBe('1 sugestão');
    expect(quantasSugestoes({ ativas: false, itens: [] })).toBe('Desligado');
  });
});
