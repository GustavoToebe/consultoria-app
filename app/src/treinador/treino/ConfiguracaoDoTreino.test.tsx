/* eslint-disable @typescript-eslint/no-require-imports */
import { ConfiguracaoDoTreino } from './ConfiguracaoDoTreino';

/**
 * Configuração do treino no Simples: sem a Metodologia, resumo só do objetivo. Abrir ou não é do `ConfiguracaoDoPlano`
 * (11/12: recolhida em todos os modos, `configuracaoComecaAberta`, testada em `dominio/cabecalhoDoEditor.test.ts`); aqui só
 * o repasse da pendência (`aberta`, `focar`).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../../ui/Campo', () => ({ Campo: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}` }) }));
jest.mock('../../ui/CampoQueCresce', () => ({ CampoQueCresce: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}` }) }));
jest.mock('../plano/ConfiguracaoDoPlano', () => ({
  ConfiguracaoDoPlano: (p: { aberta: boolean; focar?: string | null; resumo: { texto: string }[]; children?: unknown }) => require('react').createElement(require('react-native').View, { testID: 'configuracao', aberta: p.aberta, focar: p.focar, resumo: p.resumo }, p.children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const conteudo = { objetivo: 'Hipertrofia', orientacoes: null, metodologia: { nome: 'Padrão' }, sessoes: [] };
const editor = { estado: { conteudo, titulo: '' }, alterarConteudo: jest.fn() } as never;

function montar(simples: boolean, aberta = false) {
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<ConfiguracaoDoTreino editor={editor} modelo={false} simples={simples} aberta={aberta} focar={aberta ? 'objetivo' : null} aoTrocarMetodologia={jest.fn()} />); });
  const bloco = raiz.root.find((n) => n.props.testID === 'configuracao' && typeof n.type === 'string');
  const metodologia = raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Metodologia:'));
  return { bloco, metodologia };
}

const textos = (chips: { texto: string }[]) => chips.map((c) => c.texto);

describe('ConfiguracaoDoTreino', () => {
  it('Simples: sem Metodologia, resumo só do objetivo; a pendência (aberta + campo) passa adiante', () => {
    const { bloco, metodologia } = montar(true);
    expect(metodologia).toHaveLength(0);
    expect(bloco.props.aberta).toBe(false);
    expect(textos(bloco.props.resumo)).toEqual(['Hipertrofia']);
    expect(montar(true, true).bloco.props).toMatchObject({ aberta: true, focar: 'objetivo' });
  });

  it('Avançado: com Metodologia e o resumo de sempre', () => {
    const { bloco, metodologia } = montar(false);
    expect(metodologia.length).toBeGreaterThan(0);
    expect(bloco.props.aberta).toBe(false);
    expect(textos(bloco.props.resumo)).toEqual(['Hipertrofia', 'Metodologia: Padrão']);
  });
});
