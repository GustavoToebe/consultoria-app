/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { PreviaDoExercicioSimples } from './PreviaDoExercicioSimples';

/** Prévia para o aluno: o cartão da série 1 só para ver (sem − e +), a observação entre aspas e o descanso fora. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function montar(e: ExercicioPlano | null) {
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<PreviaDoExercicioSimples exercicio={e} config={CONFIGURACAO_PADRAO} />); });
  return { raiz, textos: () => raiz.root.findAllByType(RN.Text).map((t) => String(t.props.children)) };
}

describe('PreviaDoExercicioSimples', () => {
  it('nome, "Série 1 de N" com a meta, caixas inertes, observação e descanso', () => {
    const e = exercicio('e', { nome: 'Supino reto', observacao: 'Desça controlando', series: [1, 2, 3, 4].map((i) => serie(`s${i}`, { repsMin: 8, repsMax: 10, descansoSegundos: 90 })) });
    const { raiz, textos } = montar(e);
    expect(textos()).toEqual(expect.arrayContaining(['Prévia para o aluno', 'Supino reto', 'Série 1 de 4', '— kg', '— reps', '“Desça controlando”', 'Descanso de 90 s depois da série']));
    expect(textos().some((t) => t.includes('8 a 10'))).toBe(true);
    expect(raiz.root.findAll((n) => typeof n.props.onPress === 'function')).toHaveLength(0);
  });

  it('sem carga (unidade "nenhuma"): sem a caixa de kg', () => {
    const e = exercicio('e', { nome: 'Prancha', unidade: 'nenhuma', series: [serie('s1', { repsMin: 10, repsMax: 10 })] });
    expect(montar(e).textos()).not.toContain('— kg');
  });

  it('sem séries diz o que falta; sem exercício, nada', () => {
    expect(montar(exercicio('e', { nome: 'Remada', series: [] })).textos()).toContain('Sem séries ainda: escolha as séries na linha.');
    expect(montar(null).raiz.toJSON()).toBeNull();
  });
});
