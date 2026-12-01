/* eslint-disable @typescript-eslint/no-require-imports */
import { exercicio, sessao } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import type { ModoDoEditor } from '../../dominio/preferencias';
import { SegmentoDoModo, useModoDoEditor } from './ModoDoEditor';

/**
 * Modo do editor (docs/planos/modo-simples-do-editor.md, D16): URL > preferência > Avançado; o segmentado troca direto,
 * menos do Avançado para o Simples com exercício avançado, que pergunta antes e lista o porquê.
 */
const mockParams: { modo?: string } = {};
const mockPreferencias: { modoDoEditor: ModoDoEditor | null } = { modoDoEditor: null };
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, router: { setParams: (p: unknown) => mockSetParams(p) } }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, preferencias: mockPreferencias }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/DicaDeTexto', () => ({ DicaDeTexto: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: (p: object) => require('react').createElement('Escolha', p) }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: (p: object) => require('react').createElement('Painel', p) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

function ModoLido({ aoLer }: { aoLer: (m: ReturnType<typeof useModoDoEditor>) => void }) {
  aoLer(useModoDoEditor());
  return null;
}

function lerModo() {
  let lido!: ReturnType<typeof useModoDoEditor>;
  Renderer.act(() => { Renderer.create(<ModoLido aoLer={(m) => { lido = m; }} />); });
  return lido;
}

describe('useModoDoEditor', () => {
  afterEach(() => { delete mockParams.modo; mockPreferencias.modoDoEditor = null; mockSetParams.mockClear(); });

  it('sem URL nem preferência fica no Avançado (o editor de hoje)', () => expect(lerModo().modo).toBe('AVANCADO'));
  it('a preferência vale sem a URL', () => { mockPreferencias.modoDoEditor = 'SIMPLES'; expect(lerModo().modo).toBe('SIMPLES'); });
  it('a URL vence a preferência', () => { mockPreferencias.modoDoEditor = 'SIMPLES'; mockParams.modo = 'avancado'; expect(lerModo().modo).toBe('AVANCADO'); });
  it('mudar vai à URL', () => { lerModo().mudar('SIMPLES'); expect(mockSetParams).toHaveBeenCalledWith({ modo: 'simples' }); });
});

describe('SegmentoDoModo', () => {
  const simples = exercicio('a', { nome: 'Supino' });
  const emGrupo = (i: number) => exercicio(`g${i}`, { nome: `Remada ${i}`, grupoUid: 'x' });

  function montar(modo: ModoDoEditor, exercicios = [simples]) {
    const aoMudar = jest.fn();
    let raiz!: Raiz;
    Renderer.act(() => { raiz = Renderer.create(<SegmentoDoModo modo={modo} aoMudar={aoMudar} conteudo={{ sessoes: [sessao('s', exercicios)] }} config={CONFIGURACAO_PADRAO} />); });
    const escolher = (m: ModoDoEditor) => Renderer.act(() => { raiz.root.findByType('Escolha' as never).props.aoMudar(m); });
    return { raiz, aoMudar, escolher, painel: () => raiz.root.findAllByType('Painel' as never)[0] };
  }

  it('sem exercício avançado troca direto para o Simples', () => {
    const { aoMudar, escolher, painel } = montar('AVANCADO');
    escolher('SIMPLES');
    expect(aoMudar).toHaveBeenCalledWith('SIMPLES');
    expect(painel()).toBeUndefined();
  });

  it('com exercício avançado pergunta antes, com até 6 linhas e o resto contado', () => {
    const { raiz, aoMudar, escolher, painel } = montar('AVANCADO', [simples, ...Array.from({ length: 8 }, (_, i) => emGrupo(i))]);
    escolher('SIMPLES');
    expect(aoMudar).not.toHaveBeenCalled();
    expect(painel().props.rotuloConfirmar).toBe('Mudar para o Simples');
    const textos = raiz.root.findAllByType(require('react-native').Text).map((t) => String(t.props.children));
    expect(textos.filter((t) => t.startsWith('• '))).toHaveLength(6);
    expect(textos).toContain('e mais 2 exercícios');
    Renderer.act(() => painel().props.aoConfirmar());
    expect(aoMudar).toHaveBeenCalledWith('SIMPLES');
  });

  it('do Simples para o Avançado troca direto', () => {
    const { aoMudar, escolher } = montar('SIMPLES', [emGrupo(1)]);
    escolher('AVANCADO');
    expect(aoMudar).toHaveBeenCalledWith('AVANCADO');
  });
});
