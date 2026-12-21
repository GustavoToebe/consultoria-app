/* eslint-disable @typescript-eslint/no-require-imports */
import { ContatoDoAcessoPausado } from './ContatoDoAcessoPausado';

/** O contato da tela de acesso pausado: WhatsApp com a mensagem pronta, senão o e-mail (mailto e copiar), senão nada. Só dados fictícios. */
const mockAvisar = jest.fn();
const mockCopiar = jest.fn();
const mockAbrirEmail = jest.fn();
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (t: string) => mockCopiar(t) }));
jest.mock('./abrirEmailDaConsultoria', () => ({ abrirEmailDaConsultoria: (l: string) => mockAbrirEmail(l) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/IconeWhatsApp', () => ({ IconeWhatsApp: () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').CLARO, fatorTexto: 1 }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const { Linking } = require('react-native') as typeof import('react-native');

function montar(whatsapp: string | null, email: string | null, mensagem?: string) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<ContatoDoAcessoPausado whatsapp={whatsapp} email={email} mensagem={mensagem} />); });
  return raiz;
}
const botao = (raiz: import('react-test-renderer').ReactTestRenderer, nome: string) =>
  raiz.root.findAll((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function')[0];
const esperar = () => Renderer.act(async () => { await new Promise((r) => setTimeout(r, 0)); });

afterEach(() => {
  jest.restoreAllMocks();
  mockAvisar.mockReset();
  mockCopiar.mockReset();
  mockAbrirEmail.mockReset();
});

it('com WhatsApp: "Falar com meu treinador" abre o wa.me com a mensagem pronta exata', async () => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const raiz = montar('45999998888', 'contato@exemplo.com.br');
  botao(raiz, 'Falar com meu treinador pelo WhatsApp').props.onPress();
  await esperar();
  const url = new URL(abrir.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
  expect(url.searchParams.get('text')).toBe('Oi! Meu acesso está pausado e quero regularizar.');
  // O e-mail não aparece quando há WhatsApp.
  expect(raiz.root.findAllByProps({ accessibilityLabel: 'Copiar e-mail do seu treinador' })).toHaveLength(0);
  expect(mockAvisar).not.toHaveBeenCalled();
});

it('com a mensagem das vencidas: o wa.me leva o mês da cobrança', async () => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const raiz = montar('45999998888', null, 'Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026.');
  botao(raiz, 'Falar com meu treinador pelo WhatsApp').props.onPress();
  await esperar();
  // O espião do `openURL` guarda as chamadas dos casos anteriores: vale a última.
  expect(new URL(abrir.mock.calls.at(-1)![0]).searchParams.get('text')).toBe('Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026.');
});

it('WhatsApp que não abre: o aviso de falha, como na Conta', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('sem app'));
  const raiz = montar('45999998888', null);
  botao(raiz, 'Falar com meu treinador pelo WhatsApp').props.onPress();
  await esperar();
  expect(mockAvisar).toHaveBeenCalledWith('Não foi possível abrir o WhatsApp.', 'perigo');
});

it('sem WhatsApp: o e-mail como mailto e o copiar (com aviso de sucesso e de recusa)', async () => {
  mockAbrirEmail.mockResolvedValue(false);
  mockCopiar.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const raiz = montar(null, 'contato@exemplo.com.br');
  expect(raiz.root.findAllByProps({ accessibilityLabel: 'Falar com meu treinador pelo WhatsApp' })).toHaveLength(0);
  botao(raiz, 'Escrever para contato@exemplo.com.br').props.onPress();
  await esperar();
  expect(mockAbrirEmail).toHaveBeenCalledWith('mailto:contato@exemplo.com.br');
  expect(mockAvisar).toHaveBeenLastCalledWith('Não foi possível abrir o e-mail. Escreva para contato@exemplo.com.br.', 'perigo');
  botao(raiz, 'Copiar e-mail do seu treinador').props.onPress();
  await esperar();
  expect(mockCopiar).toHaveBeenCalledWith('contato@exemplo.com.br');
  expect(mockAvisar).toHaveBeenLastCalledWith('E-mail copiado.', 'sucesso');
  botao(raiz, 'Copiar e-mail do seu treinador').props.onPress();
  await esperar();
  expect(mockAvisar).toHaveBeenLastCalledWith('Não foi possível copiar. Selecione e copie à mão.', 'perigo');
});

it('sem nenhum dos dois: nada', () => {
  expect(montar(null, null).toJSON()).toBeNull();
});
