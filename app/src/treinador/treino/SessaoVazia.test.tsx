/* eslint-disable @typescript-eslint/no-require-imports */
import { SessaoVazia } from './SessaoVazia';

/** C01: o descanso fica só com a frase; o descanso ativo ganha "Adicionar cardio"; treino e acessórios vazios, o convite. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { item: 1 } }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Botao', () => ({
  Botao: (p: { rotulo: string; tipo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Text, { testID: `botao ${p.rotulo}`, tipo: p.tipo, onPress: p.aoTocar }, p.rotulo),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function montar(estado: 'vazia' | 'descanso' | 'descansoAtivo') {
  const p = { aoNovoExercicio: jest.fn(), aoNovoCardio: jest.fn(), aoAbrirModelos: jest.fn() };
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<SessaoVazia estado={estado} {...p} />); });
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => String(t.props.children));
  const botoes = () => raiz.root.findAll((n) => typeof n.type === 'string' && String(n.props.testID ?? '').startsWith('botao ')).map((n) => String(n.props.testID).slice(6));
  return { raiz, textos, botoes, ...p };
}

describe('SessaoVazia', () => {
  it('descanso: só a frase, sem botão', () => {
    const { textos, botoes } = montar('descanso');
    expect(textos()[0]).toMatch(/^Dia de descanso: esta sessão não leva exercícios/);
    expect(botoes()).toEqual([]);
  });

  it('descanso ativo: a frase e só "Adicionar cardio" (ação de construção), que chama o handler do cardio', () => {
    const { raiz, textos, botoes, aoNovoCardio, aoNovoExercicio } = montar('descansoAtivo');
    expect(textos()[0]).toMatch(/^Descanso ativo: /);
    expect(botoes()).toEqual(['Adicionar cardio']);
    const botao = raiz.root.find((n) => n.props.testID === 'botao Adicionar cardio' && typeof n.type === 'string');
    expect(botao.props.tipo).toBe('acao');
    Renderer.act(() => botao.props.onPress());
    expect(aoNovoCardio).toHaveBeenCalledTimes(1);
    expect(aoNovoExercicio).not.toHaveBeenCalled();
  });

  it('treino vazio: o convite com exercício, modelo e cardio, sem a frase do descanso', () => {
    const { textos, botoes } = montar('vazia');
    expect(textos()).toContain('Monte esta sessão');
    expect(botoes()).toEqual(['Adicionar exercício', 'Usar modelo', 'Adicionar cardio']);
  });
});
