import type { PastaModelo, Receita } from '../api/tipos';
import {
  agruparPorColecao, colecaoDoDigitado, colecoesDaArea, contagemDaColecao, ERRO_NOME_DO_MODELO_VAZIO, ERRO_NOME_EM_OUTRA_AREA, ERRO_NOME_REPETIDO, erroDoNomeDoModelo, ERRO_NOME_VAZIO, erroDoNomeDaColecao, filtrarModelos, mensagemDeExcluirColecao,
  modelosPorColecao, resumoDeModelos, SEM_COLECAO,
} from './colecoes';

const m = (nome: string, pastaId: string | null, extra: Partial<Receita> = {}): Receita => ({
  id: nome, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome, descricao: null, conteudo: null, ordem: 0, pastaId, versao: 1, ...extra,
});
const c = (id: string, nome: string): PastaModelo => ({ id, nome, versao: 1 });
const nomes = (lista: readonly Receita[]) => lista.map((r) => r.nome);

describe('agruparPorColecao', () => {
  it('coleções em ordem alfabética, "Sem coleção" por último, ordem de dentro mantida', () => {
    const grupos = agruparPorColecao(
      [m('B', 'c2'), m('C', null), m('A', 'c2'), m('D', 'c1')],
      [c('c2', 'Hipertrofia'), c('c1', 'Avançados')],
    );
    expect(grupos.map((g) => [g.pastaId, g.rotulo])).toEqual([['c1', 'Avançados'], ['c2', 'Hipertrofia'], [null, SEM_COLECAO]]);
    expect(nomes(grupos[1].itens)).toEqual(['B', 'A']);
    expect(nomes(grupos[2].itens)).toEqual(['C']);
  });

  it('coleção sem modelo não aparece e sem modelo solto não há "Sem coleção"', () => {
    expect(agruparPorColecao([m('A', 'c1')], [c('c1', 'Base'), c('c2', 'Vazia')]).map((g) => g.rotulo)).toEqual(['Base']);
    expect(agruparPorColecao([], [c('c1', 'Base')])).toEqual([]);
  });

  it('modelo de coleção que não existe mais cai em "Sem coleção"', () => {
    const grupos = agruparPorColecao([m('A', 'sumiu')], []);
    expect(grupos.map((g) => g.rotulo)).toEqual([SEM_COLECAO]);
    expect(nomes(grupos[0].itens)).toEqual(['A']);
  });

  it('ordem alfabética em português: acento não manda para o fim', () => {
    const grupos = agruparPorColecao([m('A', 'c1'), m('B', 'c2'), m('C', 'c3')], [c('c1', 'Zinco'), c('c2', 'Água'), c('c3', 'base')]);
    expect(grupos.map((g) => g.rotulo)).toEqual(['Água', 'base', 'Zinco']);
  });
});

describe('resumoDeModelos', () => {
  it('singular e plural', () => {
    expect(resumoDeModelos(1)).toBe('1 modelo');
    expect(resumoDeModelos(13)).toBe('13 modelos');
  });

  it('coleção que atravessa a página: o total dela e quantos estão nesta página', () => {
    expect(resumoDeModelos(14, 2)).toBe('14 modelos · 2 nesta página');
    expect(resumoDeModelos(14, 14)).toBe('14 modelos');
  });
});

describe('filtrarModelos', () => {
  const lista = [
    m('Semana básica', null, { descricao: 'Iniciação' }),
    m('Semana avançada', 'c1'),
    m('Dieta base', null, { tipo: 'PLANO_DIETA' }),
  ];

  it('só do tipo; busca vazia (ou só espaços) traz todos', () => {
    expect(nomes(filtrarModelos(lista, 'PLANO_TREINO', ''))).toEqual(['Semana básica', 'Semana avançada']);
    expect(nomes(filtrarModelos(lista, 'PLANO_TREINO', '  '))).toEqual(['Semana básica', 'Semana avançada']);
    expect(nomes(filtrarModelos(lista, 'PLANO_DIETA', ''))).toEqual(['Dieta base']);
    expect(filtrarModelos(lista, 'MOBILIDADE', '')).toEqual([]);
  });

  it('sem acento nem caixa, no nome e na descrição', () => {
    expect(nomes(filtrarModelos(lista, 'PLANO_TREINO', 'BASICA'))).toEqual(['Semana básica']);
    expect(nomes(filtrarModelos(lista, 'PLANO_TREINO', 'iniciação'))).toEqual(['Semana básica']);
    expect(nomes(filtrarModelos(lista, 'PLANO_TREINO', 'avancada'))).toEqual(['Semana avançada']);
    expect(filtrarModelos(lista, 'PLANO_TREINO', 'xyz')).toEqual([]);
  });
});

describe('Organizar coleções', () => {
  it('conta os modelos de todos os tipos por coleção; sem coleção não entra', () => {
    const contagem = modelosPorColecao([m('A', 'c1'), m('B', 'c1', { tipo: 'PLANO_DIETA' }), m('C', null), m('D', 'c2')]);
    expect([...contagem]).toEqual([['c1', 2], ['c2', 1]]);
    expect(contagem.get('c3')).toBeUndefined();
  });

  it('contagem com plural de verdade', () => {
    expect(contagemDaColecao(0)).toBe('Nenhum modelo');
    expect(contagemDaColecao(1)).toBe('1 modelo');
    expect(contagemDaColecao(12)).toBe('12 modelos');
  });

  it('a exclusão diz o que acontece com os modelos, sem número quando não se sabe', () => {
    expect(mensagemDeExcluirColecao(0)).toBe('Nenhum modelo será afetado.');
    expect(mensagemDeExcluirColecao(1)).toBe('O modelo continua no Planejamento, em Sem coleção.');
    expect(mensagemDeExcluirColecao(12)).toBe('Os 12 modelos continuam no Planejamento, em Sem coleção.');
    expect(mensagemDeExcluirColecao(undefined)).toBe('Os modelos dela continuam no Planejamento, em Sem coleção.');
  });

  it('nome vazio ou repetido (sem acento, caixa nem espaços) dá erro; a própria coleção não conta', () => {
    const lista = [c('c1', 'Hipertrofia'), c('c2', 'Avançados')];
    expect(erroDoNomeDaColecao('   ', lista)).toBe(ERRO_NOME_VAZIO);
    expect(erroDoNomeDaColecao('  avancados ', lista)).toBe(ERRO_NOME_REPETIDO);
    expect(erroDoNomeDaColecao('HIPERTROFIA', lista, 'c1')).toBeNull();
    expect(erroDoNomeDaColecao('Hipertrofia', lista, 'c2')).toBe(ERRO_NOME_REPETIDO);
    expect(erroDoNomeDaColecao('Força', lista)).toBeNull();
  });
});

describe('folha de novo modelo', () => {
  const lista = [c('c1', 'Hipertrofia'), c('c2', 'Avançados')];

  it('o texto da busca de coleção: vazio abre o campo, igual a uma existente escolhe ela, senão cria com o nome limpo', () => {
    expect(colecaoDoDigitado('', lista)).toEqual({ semNome: true });
    expect(colecaoDoDigitado('   ', lista)).toEqual({ semNome: true });
    expect(colecaoDoDigitado('  AVANCADOS ', lista)).toEqual({ existente: lista[1] });
    expect(colecaoDoDigitado('  Força   máxima ', lista)).toEqual({ nova: 'Força máxima' });
    // Pedaço do nome não é a coleção: vira nova (a lista filtrada mostra a existente acima).
    expect(colecaoDoDigitado('Hiper', lista)).toEqual({ nova: 'Hiper' });
  });

  it('nome do modelo vazio ou só com espaços dá erro', () => {
    expect(erroDoNomeDoModelo('')).toBe(ERRO_NOME_DO_MODELO_VAZIO);
    expect(erroDoNomeDoModelo('   ')).toBe(ERRO_NOME_DO_MODELO_VAZIO);
    expect(erroDoNomeDoModelo(' Semana A ')).toBeNull();
  });
});

describe('coleções por área do Planejamento', () => {
  const colecoes = [c('t', 'Hipertrofia'), c('d', 'Cutting'), c('v', 'Vazia'), c('m', 'Mista')];
  const modelos = [m('A', 't'), m('B', 'd', { tipo: 'PLANO_DIETA' }), m('C', 'm'), m('D', 'm', { tipo: 'REFEICAO' })];
  const ids = (lista: readonly PastaModelo[]) => lista.map((x) => x.id);

  it('mostra as da área, as vazias e a atual; a mista aparece nas duas', () => {
    expect(ids(colecoesDaArea(colecoes, modelos, ['PLANO_TREINO', 'SERIES']))).toEqual(['t', 'v', 'm']);
    expect(ids(colecoesDaArea(colecoes, modelos, ['PLANO_DIETA', 'REFEICAO']))).toEqual(['d', 'v', 'm']);
    expect(ids(colecoesDaArea(colecoes, modelos, ['PLANO_TREINO'], 'd'))).toEqual(['t', 'd', 'v', 'm']);
  });

  it('sem os modelos (não carregaram) nenhuma some', () => {
    expect(ids(colecoesDaArea(colecoes, undefined, ['PLANO_TREINO']))).toEqual(['t', 'd', 'v', 'm']);
  });

  it('a contagem e a exclusão dizem quantos são de outras áreas', () => {
    expect(contagemDaColecao(3, 2)).toBe('3 modelos, 2 de outras áreas');
    expect(contagemDaColecao(2, 1)).toBe('2 modelos, 1 de outra área');
    expect(mensagemDeExcluirColecao(3, 2)).toBe('Os 3 modelos continuam no Planejamento, em Sem coleção. 2 são de outras áreas.');
    expect(mensagemDeExcluirColecao(2, 1)).toBe('Os 2 modelos continuam no Planejamento, em Sem coleção. 1 é de outra área.');
  });

  it('nome repetido: a frase diz quando a outra coleção não está à vista', () => {
    const visiveis = colecoesDaArea(colecoes, modelos, ['PLANO_TREINO']);
    expect(erroDoNomeDaColecao('cutting', colecoes, undefined, visiveis)).toBe(ERRO_NOME_EM_OUTRA_AREA);
    expect(erroDoNomeDaColecao('vazia', colecoes, undefined, visiveis)).toBe(ERRO_NOME_REPETIDO);
  });
});
