import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { GradeDeOpcoes } from './GradeDeOpcoes';
import { Texto } from './Texto';

jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ fatorTexto: 1, cores: { texto: '#000' } }) }));
jest.mock('./Texto', () => ({ Texto: jest.fn(() => null) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const VAO = 8;
const layout = (width: number, height: number) => ({ nativeEvent: { layout: { width, height, x: 0, y: 0 } } });
const opcoes = (n: number) => Array.from({ length: n }, (_, i) => <Text key={i}>{`Opção ${i + 1}`}</Text>);

/** Monta e mede a grade com `largura` (o onLayout da web); devolve a grade (o contêiner das células) e o renderizador. */
function montar(elemento: ReactElement, largura: number) {
  let r!: ReactTestRenderer;
  act(() => { r = create(elemento); });
  // A grade é o único contêiner com onLayout cujos filhos também medem (as células).
  const grade = (): ReactTestInstance => r.root.findAll((n) => String(n.type) === 'View' && typeof n.props.onLayout === 'function'
    && n.children.some((c) => typeof c !== 'string' && typeof c.props.onLayout === 'function'))[0];
  act(() => { grade().props.onLayout(layout(largura, 0)); });
  return { grade, r };
}
const celulas = (grade: ReactTestInstance) => grade.children.filter((c): c is ReactTestInstance => typeof c !== 'string');
const estilo = (c: ReactTestInstance) => StyleSheet.flatten(c.props.style) ?? {};

/** Em quantas colunas a grade pôs as opções: largura toda (sem largura) = 1; senão, quantas células cabem na linha. */
function colunas(grade: ReactTestInstance, largura: number): number {
  const w = estilo(celulas(grade)[0]).width;
  return typeof w === 'number' ? Math.round((largura - 1 + VAO) / (w + VAO)) : 1;
}

describe('GradeDeOpcoes: linha sem buraco', () => {
  it.each([
    // [opções, largura, colunas esperadas] com células de no mínimo 120 e até 7 colunas.
    [3, 300, 1], [3, 376, 3], [3, 900, 3],
    [4, 300, 2], [4, 400, 2], [4, 504, 4],
    [5, 400, 1], [5, 631, 1], [5, 640, 5],
    [7, 600, 1], [7, 888, 7],
  ])('%i opções em %i px: %i por linha, todas da mesma largura, a linha cheia', (n, largura, esperado) => {
    const { grade } = montar(<GradeDeOpcoes rotulo="Grupo" minimo={120} maximo={7}>{opcoes(n)}</GradeDeOpcoes>, largura);
    const c = colunas(grade(), largura);
    expect(c).toBe(esperado);
    expect(n % c).toBe(0);
    const ws = celulas(grade()).map((cel) => estilo(cel).width);
    expect(new Set(ws).size).toBe(1);
    // Cada linha fecha a largura (menos o 1 px da web).
    if (c > 1) expect(c * Number(ws[0]) + VAO * (c - 1)).toBeCloseTo(largura - 1, 5);
  });

  it('o nome do grupo vai no radiogroup e o rótulo à vista pode sair', () => {
    const rotulos = () => jest.mocked(Texto).mock.calls.filter(([p]) => p.children === 'Tamanho do texto').length;
    montar(<GradeDeOpcoes rotulo="Tamanho do texto">{opcoes(2)}</GradeDeOpcoes>, 600);
    expect(rotulos()).toBeGreaterThan(0);
    jest.mocked(Texto).mockClear();
    const { grade } = montar(<GradeDeOpcoes rotulo="Tamanho do texto" rotuloVisivel={false}>{opcoes(2)}</GradeDeOpcoes>, 600);
    expect(grade().props.role).toBe('radiogroup');
    expect(grade().props['aria-label']).toBe('Tamanho do texto');
    expect(rotulos()).toBe(0);
  });

  it('linha de um grupo maior (papel nulo): sem papel nem nome próprio', () => {
    const { grade } = montar(<GradeDeOpcoes rotulo="Cor de ação" rotuloVisivel={false} papel={null}>{opcoes(2)}</GradeDeOpcoes>, 600);
    expect(grade().props.role).toBeUndefined();
    expect(grade().props['aria-label']).toBeUndefined();
  });

  it('as opções recebem as colunas decididas e a largura de cada uma quando são uma função', () => {
    const vistas: [number, number][] = [];
    montar(<GradeDeOpcoes rotulo="Grupo" minimo={120} maximo={5}>{(c, l) => { vistas.push([c, l]); return opcoes(5); }}</GradeDeOpcoes>, 700);
    expect(vistas.at(-1)).toEqual([5, (700 - 1 - 4 * 8) / 5]);
  });

  it('todas as opções com a altura da mais alta, também entre linhas; a célula que não muda de altura conta', () => {
    const { grade } = montar(<GradeDeOpcoes rotulo="Grupo" minimo={120} maximo={2}>{opcoes(4)}</GradeDeOpcoes>, 400);
    act(() => { celulas(grade())[0].props.onLayout(layout(196, 60)); });
    act(() => { celulas(grade())[3].props.onLayout(layout(196, 90)); });
    for (const c of celulas(grade())) expect(estilo(c).minHeight).toBe(90);
    // Nova largura: um quadro sem a altura mínima; só a primeira célula muda e a quarta (a mais alta) continua com 90.
    act(() => { grade().props.onLayout(layout(500, 0)); });
    for (const c of celulas(grade())) expect(estilo(c).minHeight).toBeUndefined();
    act(() => { celulas(grade())[0].props.onLayout(layout(246, 60)); });
    for (const c of celulas(grade())) expect(estilo(c).minHeight).toBe(90);
  });

  it('numa coluna, as alturas medidas antes da largura chegar ao estado continuam valendo (o layout não muda)', () => {
    let r!: ReactTestRenderer;
    act(() => { r = create(<GradeDeOpcoes rotulo="Grupo" minimo={200} maximo={5}>{opcoes(5)}</GradeDeOpcoes>); });
    const grade = () => r.root.findAll((n) => String(n.type) === 'View' && typeof n.props.onLayout === 'function'
      && n.children.some((c) => typeof c !== 'string' && typeof c.props.onLayout === 'function'))[0];
    // As células medem primeiro (já na largura da grade); a medida da grade chega depois e continua em uma coluna.
    act(() => { celulas(grade()).forEach((c, i) => c.props.onLayout(layout(400, 60 + i * 3))); });
    act(() => { grade().props.onLayout(layout(400, 0)); });
    for (const c of celulas(grade())) expect(estilo(c).minHeight).toBe(72);
  });
});
