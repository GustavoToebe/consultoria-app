/* eslint-disable @typescript-eslint/no-require-imports */
import { AdicionarProximoNoSimples, DESCRICAO_DO_ADICIONAR_NO_SIMPLES, NOTA_DO_AVANCADO } from './AdicionarProximoNoSimples';

/** Fim da lista do Simples: três botões (sem busca e sem "Criar grupo"), o texto do desenho e a nota do Avançado. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Botao', () => ({
  Botao: (p: { rotulo: string; tipo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Text, { testID: `botao ${p.rotulo}`, tipo: p.tipo, onPress: p.aoTocar }, p.rotulo),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function montar(estreito: boolean, comModelos = true) {
  const p = { aoNovoExercicio: jest.fn(), aoNovoCardio: jest.fn(), aoAbrirModelos: comModelos ? jest.fn() : undefined };
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<AdicionarProximoNoSimples estreito={estreito} {...p} />); });
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => String(t.props.children));
  return { raiz, textos, ...p };
}

describe('AdicionarProximoNoSimples', () => {
  it.each([false, true])('estreito=%s: título, texto, os três botões e a nota', (estreito) => {
    const { raiz, textos, aoNovoExercicio } = montar(estreito);
    expect(textos()).toEqual(expect.arrayContaining(['Adicionar próximo exercício', DESCRICAO_DO_ADICIONAR_NO_SIMPLES, 'Adicionar exercício', 'Adicionar cardio', 'Modelos prontos', NOTA_DO_AVANCADO]));
    expect(textos()).not.toContain('Criar grupo');
    const principal = raiz.root.find((n) => n.props.testID === 'botao Adicionar exercício' && typeof n.type === 'string');
    expect(principal.props.tipo).toBe('acao');
    Renderer.act(() => principal.props.onPress());
    expect(aoNovoExercicio).toHaveBeenCalled();
  });

  it('sem modelos, sem o botão', () => {
    expect(montar(false, false).textos()).not.toContain('Modelos prontos');
  });
});
