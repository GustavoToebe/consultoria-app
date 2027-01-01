/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { FolhaObservacaoDoExercicio } from './FolhaObservacaoDoExercicio';

/** "Observação para o aluno": a observação (vazia = nulo) e, na musculação, cadência e isometria; o cardio só a observação. */
jest.mock('./PerfilDeResistencia', () => ({ PerfilDoExercicio: () => null, ForaDaBiblioteca: ({ children }: { children?: unknown }) => children }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/Folha', () => ({
  LARGURA_FOLHA: 600,
  Folha: (p: { children?: unknown; rodape?: unknown }) => require('react').createElement(require('react-native').View, null, p.children, p.rodape),
}));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: () => null }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Campo', () => ({ Campo: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}`, campo: p }) }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}`, campo: p }) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function montar(e: ExercicioPlano) {
  const aoMudar = jest.fn();
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<FolhaObservacaoDoExercicio exercicio={e} aoMudar={aoMudar} aoFechar={jest.fn()} />); });
  const campos = () => raiz.root.findAll((n) => typeof n.type === 'string' && String(n.props.testID).startsWith('campo ')).map((n) => n.props.campo as { rotulo: string; aoMudar: (v: unknown) => void });
  return { campos, aoMudar };
}

describe('FolhaObservacaoDoExercicio', () => {
  it('musculação: observação, cadência e isometria; observação apagada vira nulo', () => {
    const { campos, aoMudar } = montar(exercicio('e', { nome: 'Agachamento', observacao: 'Desça devagar', series: [serie('s1')] }));
    expect(campos().map((c) => c.rotulo)).toEqual(['Observação para o aluno', 'Cadência (opcional)', 'Isometria (opcional)']);
    Renderer.act(() => campos()[0].aoMudar(''));
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ observacao: null }));
  });

  it('cardio: só a observação', () => {
    const { campos } = montar(exercicio('c', { nome: 'Bike', modalidade: 'CARDIO', series: [] }));
    expect(campos().map((c) => c.rotulo)).toEqual(['Observação para o aluno']);
  });
});
