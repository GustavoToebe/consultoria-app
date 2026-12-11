/* eslint-disable @typescript-eslint/no-require-imports */
import { ConfiguracaoDoTreino, resumoDaConfiguracao } from './ConfiguracaoDoTreino';

/** Configuração do treino no Simples: sem a Metodologia, sempre recolhida (abre só pelo `aberta`), resumo só do objetivo. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Campo', () => ({ Campo: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}` }) }));
jest.mock('../../ui/CampoQueCresce', () => ({ CampoQueCresce: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}` }) }));
jest.mock('../plano/ConfiguracaoDoPlano', () => ({
  ConfiguracaoDoPlano: (p: { recolhido: boolean; resumo: string; children?: unknown }) => require('react').createElement(require('react-native').View, { testID: 'configuracao', recolhido: p.recolhido, resumo: p.resumo }, p.children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const conteudo = { objetivo: 'Hipertrofia', orientacoes: null, metodologia: { nome: 'Padrão' }, sessoes: [] };
const editor = { estado: { conteudo, titulo: '' }, alterarConteudo: jest.fn() } as never;

function montar(simples: boolean, aberta = false) {
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<ConfiguracaoDoTreino editor={editor} modelo={false} simples={simples} aberta={aberta} aoTrocarMetodologia={jest.fn()} />); });
  const bloco = raiz.root.find((n) => n.props.testID === 'configuracao' && typeof n.type === 'string');
  const metodologia = raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Metodologia:'));
  return { bloco, metodologia };
}

describe('ConfiguracaoDoTreino', () => {
  it('Simples: sem Metodologia, recolhida mesmo sem título e sem sessões; abre pelo aberta', () => {
    const { bloco, metodologia } = montar(true);
    expect(metodologia).toHaveLength(0);
    expect(bloco.props.recolhido).toBe(true);
    expect(bloco.props.resumo).toBe('Objetivo: Hipertrofia');
    expect(montar(true, true).bloco.props.recolhido).toBe(false);
  });

  it('Avançado: com Metodologia e o resumo de sempre', () => {
    const { bloco, metodologia } = montar(false);
    expect(metodologia.length).toBeGreaterThan(0);
    expect(bloco.props.recolhido).toBe(false);
    expect(resumoDaConfiguracao(conteudo as never)).toBe('Objetivo: Hipertrofia · Metodologia: Padrão');
  });
});
