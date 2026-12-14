import type { OcorrenciaDaPasta } from '../api/tipos';
import {
  comoAtualizacao, corpoDoItem, ERRO_DA_DATA, ERRO_DAS_SEMANAS, errosDoItem, frequenciaDoItem, frequenciasParaAdicionar, itemPadraoDoRascunho,
  MAXIMO_DE_ITENS, mesmaListaPadrao, motivoParaNaoAdicionar, nomeDoItem, ocorrenciaEmFoco, ocorrenciasPorItem, RASCUNHO_INICIAL, textoDasDatas,
} from './itensDeAtualizacao';

// Dados fictícios: a pasta do exemplo do plano (10/12/2026 a 31/01/2027), hoje 10/12/2026.
const HOJE = '2026-12-10';
const PASTA = { tipo: 'pasta', inicio: '2026-12-10', fim: '2027-01-31' } as const;
const oc = (campos: Partial<OcorrenciaDaPasta>): OcorrenciaDaPasta => ({
  id: 'o1', itemId: 'i1', sequencia: 1, data: '2026-12-17', fase: 'NENHUMA', diasParaData: 7, diasDeAtraso: 0, atrasoAte: null, ...campos,
});

describe('frequenciaDoItem e nomeDoItem', () => {
  it('dizem a frequência na linha e o nome que o aluno vê', () => {
    expect(frequenciaDoItem({ tipo: 'SEMANAS', semanas: 1 })).toBe('Toda semana');
    expect(frequenciaDoItem({ tipo: 'SEMANAS', semanas: 2 })).toBe('A cada 2 semanas');
    expect(frequenciaDoItem({ tipo: 'MENSAL' })).toBe('Todo mês');
    expect(frequenciaDoItem({ tipo: 'FIM' })).toBe('No fim do período');
    expect(frequenciaDoItem({ tipo: 'DATA', data: '2027-01-15' })).toBe('Em 15/01/2027');
    expect(nomeDoItem({ tipo: 'SEMANAS', semanas: 1 })).toBe('Atualização semanal');
    expect(nomeDoItem({ tipo: 'SEMANAS', semanas: 2 })).toBe('Atualização a cada 2 semanas');
    expect(nomeDoItem({ tipo: 'MENSAL' })).toBe('Atualização mensal');
    expect(nomeDoItem({ tipo: 'FIM' })).toBe('Atualização do fim do período');
    expect(nomeDoItem({ tipo: 'DATA', data: '2027-01-15' })).toBe('Atualização de 15/01/2027');
  });
});

describe('frequenciasParaAdicionar', () => {
  it('na pasta: as quatro; sem o "No fim do período" quando a pasta já tem', () => {
    expect(frequenciasParaAdicionar([], PASTA).map((o) => o.valor)).toEqual(['SEMANAS', 'MENSAL', 'DATA', 'FIM']);
    expect(frequenciasParaAdicionar([{ tipo: 'FIM' }], PASTA).map((o) => o.valor)).toEqual(['SEMANAS', 'MENSAL', 'DATA']);
  });
  it('pasta sem período: "Numa data" travada com o motivo', () => {
    expect(frequenciasParaAdicionar([], { tipo: 'pasta', inicio: null, fim: null }).find((o) => o.valor === 'DATA'))
      .toEqual({ valor: 'DATA', rotulo: 'Numa data', desabilitada: true, motivo: 'Defina o início e o fim da pasta.' });
  });
  it('lista padrão: sem "Numa data"', () => {
    expect(frequenciasParaAdicionar([], { tipo: 'padrao' }).map((o) => o.valor)).toEqual(['SEMANAS', 'MENSAL', 'FIM']);
  });
});

it('motivoParaNaoAdicionar: trava no teto de 10', () => {
  expect(motivoParaNaoAdicionar(Array.from({ length: MAXIMO_DE_ITENS - 1 }))).toBeNull();
  expect(motivoParaNaoAdicionar(Array.from({ length: MAXIMO_DE_ITENS }))).toBe('Use até 10 atualizações.');
});

describe('errosDoItem', () => {
  it('semanas de 1 a 12', () => {
    expect(errosDoItem(RASCUNHO_INICIAL, PASTA, HOJE)).toEqual({});
    expect(errosDoItem({ ...RASCUNHO_INICIAL, semanas: 12 }, PASTA, HOJE)).toEqual({});
    expect(errosDoItem({ ...RASCUNHO_INICIAL, semanas: 13 }, PASTA, HOJE)).toEqual({ semanas: ERRO_DAS_SEMANAS });
    expect(errosDoItem({ ...RASCUNHO_INICIAL, semanas: 0 }, PASTA, HOJE)).toEqual({ semanas: ERRO_DAS_SEMANAS });
    expect(errosDoItem({ ...RASCUNHO_INICIAL, semanas: null }, PASTA, HOJE)).toEqual({ semanas: ERRO_DAS_SEMANAS });
    expect(errosDoItem({ ...RASCUNHO_INICIAL, semanas: 1.5 }, PASTA, HOJE)).toEqual({ semanas: ERRO_DAS_SEMANAS });
  });
  it('data dentro do período e de hoje em diante (as pontas valem)', () => {
    const data = (d: string) => errosDoItem({ ...RASCUNHO_INICIAL, tipo: 'DATA', data: d }, PASTA, HOJE);
    expect(data('10/12/2026')).toEqual({});
    expect(data('31/01/2027')).toEqual({});
    expect(data('01/02/2027')).toEqual({ data: ERRO_DA_DATA });
    expect(data('09/12/2026')).toEqual({ data: ERRO_DA_DATA });
    expect(data('')).toEqual({ data: ERRO_DA_DATA });
    expect(data('31/02/2027')).toEqual({ data: ERRO_DA_DATA });
    // Pasta que já começou: a data de antes de hoje não vale, mesmo dentro do período.
    expect(errosDoItem({ ...RASCUNHO_INICIAL, tipo: 'DATA', data: '11/12/2026' }, PASTA, '2026-12-12')).toEqual({ data: ERRO_DA_DATA });
  });
  it('mensal e fim não têm o que conferir; semanas de outro tipo não contam', () => {
    expect(errosDoItem({ ...RASCUNHO_INICIAL, tipo: 'MENSAL', semanas: null }, PASTA, HOJE)).toEqual({});
    expect(errosDoItem({ ...RASCUNHO_INICIAL, tipo: 'FIM', semanas: 99 }, PASTA, HOJE)).toEqual({});
  });
});

describe('corpoDoItem e itemPadraoDoRascunho', () => {
  it('o campo de outro tipo vai nulo; a data vai em ISO', () => {
    expect(corpoDoItem({ tipo: 'SEMANAS', semanas: 2, data: '15/01/2027', questionarioId: 'q1' }, HOJE))
      .toEqual({ tipo: 'SEMANAS', semanas: 2, data: null, questionarioId: 'q1' });
    expect(corpoDoItem({ tipo: 'DATA', semanas: 2, data: '15/01/2027', questionarioId: null }, HOJE))
      .toEqual({ tipo: 'DATA', semanas: null, data: '2027-01-15', questionarioId: null });
    expect(itemPadraoDoRascunho({ tipo: 'MENSAL', semanas: 3, data: '', questionarioId: null }))
      .toEqual({ tipo: 'MENSAL', semanas: null, questionarioId: null });
  });
});

it('mesmaListaPadrao: na ordem, ausente igual a nulo', () => {
  const a = [{ tipo: 'FIM' as const }, { tipo: 'SEMANAS' as const, semanas: 1, questionarioId: 'q1' }];
  expect(mesmaListaPadrao(a, [{ tipo: 'FIM', semanas: null, questionarioId: null }, { tipo: 'SEMANAS', semanas: 1, questionarioId: 'q1' }])).toBe(true);
  expect(mesmaListaPadrao(a, [...a].reverse())).toBe(false);
  expect(mesmaListaPadrao(a, [a[0]])).toBe(false);
  expect(mesmaListaPadrao(a, [a[0], { ...a[1], questionarioId: null }])).toBe(false);
});

describe('ocorrenciaEmFoco', () => {
  it('a enviada mais antiga, senão a não enviada mais antiga, senão a última', () => {
    const revisada = oc({ id: 'r', fase: 'REVISADA' });
    const atrasada = oc({ id: 'a', fase: 'ATRASADA' });
    const proxima = oc({ id: 'p', fase: 'NENHUMA' });
    const enviada = oc({ id: 'e', fase: 'ENVIADA' });
    expect(ocorrenciaEmFoco([revisada, atrasada, enviada, proxima])?.id).toBe('e');
    expect(ocorrenciaEmFoco([revisada, atrasada, proxima])?.id).toBe('a');
    expect(ocorrenciaEmFoco([revisada, oc({ id: 'r2', fase: 'REVISADA' })])?.id).toBe('r2');
    expect(ocorrenciaEmFoco([])).toBeNull();
  });
});

it('ocorrenciasPorItem: agrupa pelo item vivo e guarda as de item removido', () => {
  const { doItem, soltas } = ocorrenciasPorItem([oc({ id: '1', itemId: 'a' }), oc({ id: '2', itemId: 'x' }), oc({ id: '3', itemId: 'a' })], [{ id: 'a' }, { id: 'b' }]);
  expect(doItem('a').map((o) => o.id)).toEqual(['1', '3']);
  expect(doItem('b')).toEqual([]);
  expect(soltas.map((o) => o.id)).toEqual(['2']);
});

it('comoAtualizacao e textoDasDatas', () => {
  expect(comoAtualizacao(oc({ data: '2026-12-17', atrasoAte: '2026-12-20' }))).toEqual({ fase: 'NENHUMA', dataAtualizacao: '2026-12-17', atrasoAte: '2026-12-20', diasParaData: 7, diasDeAtraso: 0 });
  expect(textoDasDatas(1)).toBe('1 data');
  expect(textoDasDatas(6)).toBe('6 datas');
});
