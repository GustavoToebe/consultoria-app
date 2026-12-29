/* eslint-disable @typescript-eslint/no-require-imports */
import { CartaoAssinar } from './CartaoAssinar';
import { TelaTesteEncerrado } from './TelaTesteEncerrado';

/**
 * Regra das lojas (o e2e só roda a web): no celular com a chave de pagamento da plataforma desligada, nem plano, nem preço, nem
 * contratar, só o suporte. Com a chave ligada, os planos voltam.
 */
let mockChaves = { pagarNoIos: false, pagarNoAndroid: false };
const mockTexto = (conteudo: unknown) => require('react').createElement(require('react-native').Text, null, conteudo);
const mockPassa = ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children);
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ marca: { nome: 'Consultoria Aurora' }, sair: jest.fn(), ...mockChaves }) }));
jest.mock('../../api/assinatura', () => ({ resumoDaConta: jest.fn() }));
jest.mock('../../ui/useCarregar', () => ({ useCarregar: () => ({ dados: { alunos: 8, equipe: 1, treinos: 14, dietas: 6 } }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => mockTexto(children) }));
jest.mock('../../ui/Botao', () => ({ Botao: ({ rotulo }: { rotulo: string }) => mockTexto(`[${rotulo}]`) }));
jest.mock('../../ui/Cartao', () => ({ Cartao: (p: { children?: unknown }) => mockPassa(p) }));
jest.mock('../../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: (p: { children?: unknown }) => mockPassa(p) }));
jest.mock('../../ui/IconeWhatsApp', () => ({ IconeWhatsApp: () => null }));
jest.mock('../../ui/abrirEmailDoSuporte', () => ({ abrirEmailDoSuporte: jest.fn() }));
jest.mock('../../ui/CartaoDeIndicador', () => ({ CartaoDeIndicador: ({ rotulo, valor }: { rotulo: string; valor: string }) => mockTexto(`{${rotulo}: ${valor}}`) }));
jest.mock('../../ui/GradeDeIndicadores', () => ({ GradeDeIndicadores: (p: { children?: unknown }) => mockPassa(p) }));
jest.mock('../../ui/TelaPublica', () => ({
  LARGURA_PUBLICA: 440,
  TelaPublica: ({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: unknown }) =>
    require('react').createElement(require('react-native').View, null, mockTexto(titulo), mockTexto(subtitulo), children),
}));
jest.mock('../../ui/EscolhaEmCartoes', () => ({
  EscolhaEmCartoes: ({ opcoes }: { opcoes: { titulo: string; destaque: { valor: string } }[] }) =>
    mockTexto(opcoes.map((o) => `${o.titulo} ${o.destaque.valor}`).join(' | ')),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const { Platform, Text } = require('react-native') as typeof import('react-native');

function textos(elemento: React.ReactElement) {
  let arvore!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { arvore = Renderer.create(elemento); });
  return arvore.root.findAllByType(Text).map((t) => String(t.props.children)).join('\n');
}

const sistema = Platform.OS;
afterAll(() => { Platform.OS = sistema; });

describe.each([['ios', 'pagarNoIos'], ['android', 'pagarNoAndroid']] as const)('%s', (os, chave) => {
  beforeEach(() => { Platform.OS = os; mockChaves = { pagarNoIos: false, pagarNoAndroid: false }; });

  it.each([['tela do fim', TelaTesteEncerrado], ['Assinatura e faturas', CartaoAssinar]] as const)('%s: sem a chave, só o suporte', (_nome, Peca) => {
    const tela = textos(<Peca />);
    expect(tela).toContain('[Falar com o suporte]');
    expect(tela).not.toMatch(/R\$|Starter|Contratar|Escolh|WhatsApp/);
  });

  it.each([['tela do fim', TelaTesteEncerrado], ['Assinatura e faturas', CartaoAssinar]] as const)('%s: com a chave da plataforma, os planos', (_nome, Peca) => {
    mockChaves = { ...mockChaves, [chave]: true };
    const tela = textos(<Peca />);
    expect(tela).toContain('Starter');
    expect(tela).toContain('[Contratar Starter pelo WhatsApp]');
  });
});
